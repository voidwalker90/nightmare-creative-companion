import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { streamResponse } from "@lovable.dev/ai-gateway";
import { authenticateAIRequest, publicAIError } from "@/lib/ai.server";

const requestSchema = z.object({
  mode: z.enum(["chat", "code", "website", "game", "debug", "search", "document"]),
  assistant: z.enum(["nightmare", "nexus"]).optional().default("nightmare"),
  conversationId: z.string().uuid().optional(),
  message: z.string().trim().max(20_000).optional(),
  prompt: z.string().trim().max(30_000).optional(),
  webSearch: z.boolean().optional(),
  collaborate: z.boolean().optional().default(false),
  documentText: z.string().max(120_000).optional(),
  documentName: z.string().max(255).optional(),
});

const modeInstructions = {
  chat: "Be a thoughtful general-purpose copilot. Use the conversation history and saved memories when relevant.",
  code: "Act as a senior software engineer. Generate complete, idiomatic code with a concise explanation. Include important edge cases and never claim to have run code you did not run.",
  website:
    "Act as a senior web product engineer. Help plan and build polished, accessible websites. Provide concrete implementation code when requested.",
  game: "Act as a senior game developer. Help with game loops, mechanics, rendering, physics, and debugging. Provide practical, runnable guidance.",
  debug:
    "Act as a debugging expert. Identify likely causes, explain the reasoning, and provide a corrected implementation. Ask for missing error context when necessary.",
  search:
    "Use web search to answer with current, source-grounded information. Cite sources inline when available and distinguish facts from uncertainty.",
  document:
    "Analyze the supplied document carefully. Summarize key points, extract important facts, and answer the user's question without inventing content.",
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
          return Response.json(
            { error: error instanceof Error ? error.message : "Unauthorized" },
            { status: 401 },
          );
        }
        const isChat = Boolean(body.conversationId);
        const userText = body.message ?? body.prompt;
        if (!userText)
          return Response.json({ error: "A message or prompt is required." }, { status: 400 });

        const encoder = new TextEncoder();
        const stream = new ReadableStream<Uint8Array>({
          async start(controller) {
            const send = (event: object) =>
              controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
            let fullText = "";
            let completed = false;
            const usage = { input_tokens: 0, output_tokens: 0 };
            try {
              let conversationTitle: string | undefined;
              const documentContext = body.documentText
                ? `\n\nAttached document: ${body.documentName ?? "Uploaded document"}\n---\n${body.documentText}`
                : "";
              const completeUserText = `${userText}${documentContext}`;
              if (isChat && body.conversationId) {
                const { data: conversation, error: conversationError } = await auth.supabase
                  .from("conversations")
                  .select("id, title, model")
                  .eq("id", body.conversationId)
                  .eq("user_id", auth.userId)
                  .single();
                if (conversationError || !conversation) throw new Error("Conversation not found.");
                const storedAssistant = conversation.model === "nexus" ? "nexus" : "nightmare";
                if (storedAssistant !== body.assistant)
                  throw new Error("This conversation belongs to the other assistant.");
                conversationTitle = conversation.title;
                const { error: insertError } = await auth.supabase
                  .from("messages")
                  .insert({
                    conversation_id: body.conversationId,
                    user_id: auth.userId,
                    role: "user",
                    content: completeUserText,
                  });
                if (insertError) throw insertError;
                const title =
                  conversation.title === "New transmission"
                    ? userText.slice(0, 64)
                    : conversation.title;
                const { error: updateError } = await auth.supabase
                  .from("conversations")
                  .update({ title, last_message_at: new Date().toISOString() })
                  .eq("id", body.conversationId);
                if (updateError) throw updateError;
              }

              const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
              const { data: settings, error: settingsError } = await supabaseAdmin
                .from("system_settings")
                .select("system_prompt, web_search_enabled")
                .eq("id", "global")
                .maybeSingle();
              if (settingsError) throw settingsError;
              const memories = await auth.supabase
                .from("memories")
                .select("title, content")
                .order("updated_at", { ascending: false })
                .limit(8);
              if (memories.error) throw memories.error;
              const memoryContext = memories.data.length
                ? `\n\nSaved user memories:\n${memories.data.map((memory) => `- ${memory.title}: ${memory.content}`).join("\n")}`
                : "";
              const webSearchAllowed = settings?.web_search_enabled !== false;
              const selectedModeInstructions =
                body.mode === "search" && !webSearchAllowed
                  ? "Answer using your existing knowledge only. Live web search is disabled; do not imply that you searched the web."
                  : modeInstructions[body.mode];
              const sharedInstructions = `${settings?.system_prompt ?? "You are a precise and creative AI copilot."}\n\n${selectedModeInstructions}${memoryContext}`;
              const identityInstructions =
                body.assistant === "nexus"
                  ? "You are NIGHTMARE NEXUS, an independent second AI with a bold, analytical, inventive personality. Be explicit about your own perspective and provide rigorous reasoning, creative alternatives, coding expertise, brainstorming, and practical game-development guidance."
                  : "You are NIGHTMARE AI, the original NIGHTMARE assistant: a clear, pragmatic, supportive creative copilot.";
              const instructions = `${sharedInstructions}\n\n${identityInstructions}`;

              let input: { role: "user" | "assistant"; content: string }[];
              if (isChat && body.conversationId) {
                const history = await auth.supabase
                  .from("messages")
                  .select("role, content")
                  .eq("conversation_id", body.conversationId)
                  .eq("user_id", auth.userId)
                  .order("created_at", { ascending: false })
                  .limit(40);
                if (history.error) throw history.error;
                input = history.data
                  .reverse()
                  .filter(
                    (message): message is { role: "user" | "assistant"; content: string } =>
                      message.role === "user" || message.role === "assistant",
                  );
              } else {
                input = [{ role: "user", content: completeUserText }];
              }

              const useWebSearch =
                webSearchAllowed && (body.mode === "search" || body.webSearch === true);
              const modelRequest = {
                model: "openai/gpt-6.1-sol" as const,
                ...(useWebSearch ? { tools: [{ type: "web_search" as const }] } : {}),
              };
              let finalInput = input;
              let finalInstructions = instructions;
              if (body.collaborate) {
                let firstPerspective = "";
                let firstComplete = false;
                const firstPass = await streamResponse(
                  {
                    ...modelRequest,
                    instructions: `${sharedInstructions}\n\nYou are NIGHTMARE AI. Provide an independent solution, assumptions, risks, and useful alternatives. This is an internal draft for NEXUS to review.`,
                    input,
                  },
                  { signal: request.signal },
                );
                for await (const event of firstPass) {
                  if (event.type === "response.output_text.delta") firstPerspective += event.delta;
                  else if (event.type === "response.completed") {
                    firstComplete = true;
                    usage.input_tokens += event.response.usage?.input_tokens ?? 0;
                    usage.output_tokens += event.response.usage?.output_tokens ?? 0;
                  } else if (event.type === "response.incomplete") {
                    throw new Error("The first collaboration pass did not complete.");
                  }
                }
                if (!firstComplete || !firstPerspective.trim())
                  throw new Error("The first collaboration pass returned no answer.");
                finalInput = [
                  ...input,
                  {
                    role: "assistant",
                    content: `NIGHTMARE AI's independent draft:\n${firstPerspective}`,
                  },
                  {
                    role: "user",
                    content:
                      "Review NIGHTMARE AI's draft as NIGHTMARE NEXUS. Correct errors, add missing reasoning and game-development or coding detail where relevant, reconcile conflicting ideas, then return one polished answer.",
                  },
                ];
                finalInstructions = `${sharedInstructions}\n\nYou are NIGHTMARE NEXUS. Review NIGHTMARE AI's independent draft, correct errors, add useful reasoning, and provide a single synthesized final answer rather than a transcript.`;
              }
              const aiStream = await streamResponse(
                {
                  ...modelRequest,
                  instructions: finalInstructions,
                  input: finalInput,
                },
                { signal: request.signal },
              );
              for await (const event of aiStream) {
                if (event.type === "response.output_text.delta") {
                  fullText += event.delta;
                  send({ type: "delta", text: event.delta });
                } else if (
                  event.type === "response.web_search_call.searching" ||
                  event.type === "response.web_search_call.in_progress"
                ) {
                  send({ type: "tool", tool: "web_search", status: "searching" });
                } else if (event.type === "response.web_search_call.completed") {
                  send({ type: "tool", tool: "web_search", status: "completed" });
                } else if (event.type === "response.completed") {
                  completed = true;
                  usage.input_tokens += event.response.usage?.input_tokens ?? 0;
                  usage.output_tokens += event.response.usage?.output_tokens ?? 0;
                } else if (event.type === "response.incomplete") {
                  throw new Error("The model did not complete the response.");
                }
              }

              if (completed && fullText.trim()) {
                if (isChat && body.conversationId) {
                  const { error: assistantError } = await auth.supabase
                    .from("messages")
                    .insert({
                      conversation_id: body.conversationId,
                      user_id: auth.userId,
                      role: "assistant",
                      content: fullText,
                    });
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
        return new Response(stream, {
          headers: {
            "Content-Type": "text/event-stream; charset=utf-8",
            "Cache-Control": "no-cache",
          },
        });
      },
    },
  },
});
