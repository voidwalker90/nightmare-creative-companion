import { createFileRoute } from "@tanstack/react-router";
import { streamResponse } from "@lovable.dev/ai-gateway";
import { z } from "zod";
import { authenticateAIRequest, publicAIError } from "@/lib/ai.server";

const gameSchema = z.object({
  title: z.string().trim().min(1).max(100),
  summary: z.string().trim().min(1).max(500),
  dimension: z.enum(["2d", "3d"]),
  html: z
    .string()
    .min(100)
    .max(120_000)
    .refine((html) => /<html[\s>]/i.test(html), "The game must be a complete HTML document.")
    .refine((html) => /<script[\s>]/i.test(html), "The game must include playable game logic."),
});
const requestSchema = z.object({
  prompt: z.string().trim().min(8).max(5000),
  existing: gameSchema.omit({ html: true }).extend({ html: gameSchema.shape.html }).optional(),
});

export const Route = createFileRoute("/api/games/generate")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let input: z.infer<typeof requestSchema>;
        try {
          input = requestSchema.parse(await request.json());
        } catch {
          return Response.json({ error: "Describe the game you want to create." }, { status: 400 });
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
        try {
          const instructions = [
            "You are NIGHTMARE's game-generation engine. Return only one valid JSON object with exactly these keys: title, summary, dimension, html.",
            'dimension must be "2d" or "3d". html must be a complete, self-contained HTML document containing a playable game.',
            "Use inline CSS and JavaScript only; do not load external libraries, fonts, images, or network resources. Create original shapes with Canvas, CSS, or WebGL. Include responsive controls, a clear start/restart flow, instructions, and a win/lose or progress state. Support keyboard and touch where practical. Add levels/maps, NPCs/enemies, quests, inventory, health, menus, sound-like cues, and progression when they fit the concept.",
            "Keep the complete HTML under 100 KB. Escape newlines and quotes correctly for JSON. Do not wrap the JSON in Markdown.",
            "When editing an existing project, preserve its working mechanics and visual identity; change only what the user's request asks for and retain all unspecified features.",
          ].join("\n");
          const userContent = input.existing
            ? `Existing project:\n${JSON.stringify(input.existing)}\n\nRequested edits:\n${input.prompt}`
            : `Create this game:\n${input.prompt}`;
          const result = await streamResponse(
            {
              model: "openai/gpt-6.1-sol",
              instructions,
              input: [{ role: "user", content: userContent }],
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
              throw new Error("The model did not complete the game project.");
            }
          }
          if (!completed) throw new Error("The model returned an incomplete game project.");
          const json = text
            .trim()
            .replace(/^```(?:json)?\s*/i, "")
            .replace(/\s*```$/, "");
          const project = gameSchema.parse(JSON.parse(json));
          const { error: usageError } = await auth.supabase.from("usage_events").insert({
            user_id: auth.userId,
            kind: "game_creator",
            model: "openai/gpt-6.1-sol",
            input_tokens: usage.input_tokens,
            output_tokens: usage.output_tokens,
            metadata: { title: project.title, dimension: project.dimension },
          });
          if (usageError) console.error("[NIGHTMARE] Game creator usage event failed", usageError);
          return Response.json(project);
        } catch (error) {
          return Response.json({ error: publicAIError(error) }, { status: 502 });
        }
      },
    },
  },
});
