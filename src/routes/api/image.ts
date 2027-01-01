import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { generateImage } from "@lovable.dev/ai-gateway";
import { authenticateAIRequest, publicAIError } from "@/lib/ai.server";

const schema = z.object({ prompt: z.string().trim().min(3).max(4000), size: z.enum(["1024x1024", "1536x1024", "1024x1536"]) });

export const Route = createFileRoute("/api/image")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let input: z.infer<typeof schema>;
        try {
          input = schema.parse(await request.json());
        } catch {
          return Response.json({ error: "Describe the image you want to generate." }, { status: 400 });
        }
        let auth;
        try {
          auth = await authenticateAIRequest(request);
        } catch (error) {
          return Response.json(
            { error: error instanceof Error ? error.message : "Sign in to generate images." },
            { status: 401 },
          );
        }
        try {
          const result = await generateImage({ model: "openai/gpt-image-2.5-sunburst", prompt: input.prompt, size: input.size, quality: "medium", output_format: "png" });
          const image = result.data?.[0];
          if (!image?.b64_json && !image?.url) return Response.json({ error: "The image service returned no image." }, { status: 502 });
          const { error: usageError } = await auth.supabase.from("usage_events").insert({ user_id: auth.userId, kind: "image", model: "openai/gpt-image-2.5-sunburst", input_tokens: result.usage?.input_tokens ?? 0, output_tokens: result.usage?.output_tokens ?? 0, metadata: { size: input.size } });
          if (usageError) console.error("[NIGHTMARE] Image usage event failed", usageError);
          return Response.json({ image: image.b64_json ? `data:image/png;base64,${image.b64_json}` : image.url, revisedPrompt: image.revised_prompt });
        } catch (error) {
          return Response.json({ error: publicAIError(error) }, { status: 502 });
        }
      },
    },
  },
});
