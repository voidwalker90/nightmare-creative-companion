import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { streamResponse } from "@lovable.dev/ai-gateway";
import { authenticateAIRequest, publicAIError } from "@/lib/ai.server";

const requestSchema = z.object({
  mode: z.enum(["chat", "code", "website", "game", "debug", "search", "document"]),
  conversationId: z.string().uuid().optional(),
  message: z.string().trim().max(20_000).optional(),
  prompt: z.string().trim().max(30_000).optional(),
  webSearch: z.boolean().optional(),
  documentText: z.string().max(120_000).optional(),
  documentName: z.string().max(255).optional(),
});

const modeInstructions = {
  chat: "Be a thoughtful general-purpose copilot. Use the conversation history and saved memories when relevant.",
  code: "Act as a senior software engineer. Generate complete, idiomatic code with a concise explanation. Include important edge cases and never claim to have run code you did not run.",
  website: "Act as a senior web product engineer. Help plan and build polished, accessible websites. Provide concrete implementation code when requested.",
  game: "Act as a senior game developer. Help with game loops, mechanics, rendering, physics, and debugging. Provide practical, runnable guidance.",
  debug: "Act as a debugging expert. Identify likely causes, explain the reasoning, and provide a corrected implementation. Ask for missing error context when necessary.",
  search: "Use web search to answer with current, source-grounded information. Cite sources inline when available and distinguish facts from uncertainty.",
  document: "Analyze the supplied document carefully. Summarize key points, extract important facts, and answer the user's question without inventing content.",
} as const;

export const Route = createFileRoute("/api/ai/stream")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: z.infer<typeof requestSchema>;
        try {
          body = requestSchema.parse(await request.json());
        } catch {
          return Response.json({ error: "Invalid AI request." }, { status: 400 });
        }
        let auth;
        try {
          auth = await authenticateAIRequest(request);
        } catch (error) {
          return Response.json({ error: error instanceof Error ? error.message : "Unauthorized" }, { status: 401 });
        }
        const isChat = body.mode === "chat";
        const userText = isChat ? body.message : body.prompt;
        if (!userText) return Response.json({ error: "A message or prompt is required." }, { status: 400 });
        if (isChat && !body.conversationId) return Response.json({ error: "A conversation is required." }, { status: 400 });

        const encoder = new TextEncoder();
        const stream = new ReadableStream<Uint8Array>({
          async start(controller) {
            const send = (event: object) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
            let fullText = "";
            let completed = false;
            let usage: { input_tokens?: number; output_tokens?: number } | undefined;
            try {
              let conversationTitle: string | undefined;
              if (isChat && body.conversationId) {
                const { data: conversation, error: conversationError } = await auth.supabase.from("conversations").select("id, title, model").eq("id", body.conversationId).eq("user_id", auth.userId).single();
                if (conversationError || !conversation) throw new Error("Conversation not found.");
                conversationTitle = conversation.title;
                const { error: insertError } = await auth.supabase.from("messages").insert({ conversation_id: body.conversationId, user_id: auth.userId, role: "user", content: userText });
                if (insertError) throw insertError;
                const title = conversation.title === "New transmission" ? userText.slice(0, 64) : conversation.title;
                const { error: updateError } = await auth.supabase.from("conversations").update({ title, last_message_at: new Date().toISOString() }).eq("id", body.conversationId);
                if (updateError) throw updateError;
              }

              const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
              const { data: settings, error: settingsError } = await supabaseAdmin.from("system_settings").select("system_prompt, web_search_enabled").eq("id", "global").maybeSingle();
              if (settingsError) throw settingsError;
              const memories = await auth.supabase.from("memories").select("title, content").order("updated_at", { ascending: false }).limit(8);
              if (memories.error) throw memories.error;
              const memoryContext = memories.data.length ? `\n\nSaved user memories:\n${memories.data.map((memory) => `- ${memory.title}: ${memory.content}`).join("\n")}` : "";
              const instructions = `${settings?.system_prompt ?? "You are NIGHTMARE ∞, a precise and creative AI copilot."}\n\n${modeInstructions[body.mode]}${memoryContext}`;

              let input: { role: "user" | "assistant"; content: string }[];
              if (isChat && body.conversationId) {
                const history = await auth.supabase.from("messages").select("role, content").eq("conversation_id", body.conversationId).eq("user_id", auth.userId).order("created_at", { ascending: false }).limit(40);
                if (history.error) throw history.error;
                input = history.data.reverse().filter((message): message is { role: "user" | "assistant"; content: string } => message.role === "user" || message.role === "assistant");
              } else {
                const documentContext = body.documentText ? `\n\nDocument: ${body.documentName ?? "Uploaded document"}\n---\n${body.documentText}` : "";
                input = [{ role: "user", content: `${userText}${documentContext}` }];
              }

              const useWebSearch = body.mode === "search" || (body.webSearch === true && settings?.web_search_enabled !== false);
              const aiStream = await streamResponse({
                model: "openai/gpt-6.1-sol",
                instructions,
                input,
                ...(useWebSearch ? { tools: [{ type: "web_search" as const }] } : {}),
              }, { signal: request.signal });
              for await (const event of aiStream) {
                if (event.type === "response.output_text.delta") {
                  fullText += event.delta;
                  send({ type: "delta", text: event.delta });
                } else if (event.type === "response.web_search_call.searching" || event.type === "response.web_search_call.in_progress") {
                  send({ type: "tool", tool: "web_search", status: "searching" });
                } else if (event.type === "response.web_search_call.completed") {
                  send({ type: "tool", tool: "web_search", status: "completed" });
                } else if (event.type === "response.completed") {
                  completed = true;
                  usage = event.response.usage;
                } else if (event.type === "response.failed" || event.type === "response.incomplete" || event.type === "error") {
                  throw new Error("The model did not complete the response.");
                }
              }

              if (completed && fullText.trim()) {
                if (isChat && body.conversationId) {
                  const { error: assistantError } = await auth.supabase.from("messages").insert({ conversation_id: body.conversationId, user_id: auth.userId, role: "assistant", content: fullText });
                  if (assistantError) throw assistantError;
                }
                const { error: usageError } = await auth.supabase.from("usage_events").insert({
                  user_id: auth.userId,
                  kind: body.mode,
                  model: "openai/gpt-6.1-sol",
                  input_tokens: usage?.input_tokens ?? 0,
                  output_tokens: usage?.output_tokens ?? 0,
                  metadata: conversationTitle ? { conversationTitle } : {},
                });
                if (usageError) console.error("[NIGHTMARE] Usage event failed", usageError);
              }
              send({ type: "done" });
            } catch (error) {
              send({ type: "error", message: publicAIError(error) });
            } finally {
              controller.close();
            }
          },
        });
        return new Response(stream, { headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache" } });
      },
    },
  },
});
