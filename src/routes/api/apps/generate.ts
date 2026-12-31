import { streamResponse } from "@lovable.dev/ai-gateway";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { authenticateAIRequest, publicAIError } from "@/lib/ai.server";
import { appProjectMime, savedAppProjectSchema } from "@/lib/app-projects";
import { allowCatalogRequest } from "@/lib/catalog-cache.server";

const requestSchema = z.object({
  prompt: z.string().trim().min(8).max(5000),
  existing: savedAppProjectSchema.omit({ version: true, updatedAt: true }).optional(),
});

export const Route = createFileRoute("/api/apps/generate")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let input: z.infer<typeof requestSchema>;
        try {
          input = requestSchema.parse(await request.json());
        } catch {
          return Response.json({ error: "Describe the application you want to create." }, { status: 400 });
        }
        let auth;
        try {
          auth = await authenticateAIRequest(request);
        } catch (error) {
          return Response.json(
            { error: error instanceof Error ? error.message : "Sign in to create apps." },
            { status: 401 },
          );
        }

        const limit = allowCatalogRequest(`app-generator:${auth.userId}`, 4);
        if (!limit.allowed) {
          return Response.json(
            { error: "App generation is rate limited. Wait briefly before creating another project." },
            { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
          );
        }

        try {
          const instructions = [
            "You are NIGHTMARE App Creator. Return only a JSON object with exactly these string keys: title, summary, html.",
            "Create a complete, responsive, usable web application in one self-contained HTML document with inline CSS and JavaScript. Implement real interactions and meaningful navigation for the user's requested app. Use keyboard and touch input where useful.",
            "Do not include external scripts, stylesheets, fonts, images, network requests, API credentials, iframes, object/embed elements, or hidden data collection. Use CSS, inline SVG, and browser APIs only. Do not pretend this output is a native Android APK; it is a web app preview and export.",
            "Never include code that reads parent/top frames, cookies, or attempts to escape its iframe sandbox. Keep source under 70 KB. Escape JSON strings correctly; do not wrap the response in Markdown.",
            "When editing existing code, preserve working features and only implement the requested changes.",
          ].join("\n");
          const content = input.existing
            ? `Current private app project:\n${JSON.stringify(input.existing)}\n\nRequested change:\n${input.prompt}`
            : `Create this web application:\n${input.prompt}`;
          const result = await streamResponse(
            {
              model: "openai/gpt-6.1-sol",
              instructions,
              input: [{ role: "user", content }],
            },
            { signal: request.signal },
          );
          let text = "";
          let completed = false;
          let usage = { input_tokens: 0, output_tokens: 0 };
          for await (const event of result) {
            if (event.type === "response.output_text.delta") text += event.delta;
            else if (event.type === "response.completed") {
              completed = true;
              usage = {
                input_tokens: event.response.usage?.input_tokens ?? 0,
                output_tokens: event.response.usage?.output_tokens ?? 0,
              };
            } else if (event.type === "response.incomplete") {
              throw new Error("The model did not complete the app project.");
            }
          }
          if (!completed) throw new Error("The model returned an incomplete app project.");
          const json = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
          const generated = z.object({
            title: z.string().trim().min(1).max(100),
            summary: z.string().trim().min(1).max(500),
            html: savedAppProjectSchema.shape.html,
          }).parse(JSON.parse(json));
          const { error: usageError } = await auth.supabase.from("usage_events").insert({
            user_id: auth.userId,
            kind: "app_creator",
            model: "openai/gpt-6.1-sol",
            input_tokens: usage.input_tokens,
            output_tokens: usage.output_tokens,
            metadata: { title: generated.title, mime_type: appProjectMime },
          });
          if (usageError) console.error("[NIGHTMARE App Creator] Usage event insert failed.", usageError);
          return Response.json(generated);
        } catch (error) {
          return Response.json({ error: publicAIError(error) }, { status: 502 });
        }
      },
    },
  },
});
