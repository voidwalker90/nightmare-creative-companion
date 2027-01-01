import { afterEach, describe, expect, it, vi } from "vitest";
import { streamAI } from "@/lib/ai-client";

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: vi.fn(async () => ({
        data: { session: { access_token: "test-access-token" } },
      })),
    },
  },
}));

afterEach(() => {
  vi.unstubAllGlobals();
});

function responseWithChunks(chunks: string[]) {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(new TextEncoder().encode(chunk));
      controller.close();
    },
  });
  return new Response(body, { status: 200 });
}

describe("AI response streaming", () => {
  it("parses split server events and requires a completion event", async () => {
    const delta = `data: ${JSON.stringify({ type: "delta", text: "Hello" })}\n\n`;
    const done = `data: ${JSON.stringify({ type: "done" })}\n\n`;
    const fetchMock = vi
      .fn()
      .mockResolvedValue(responseWithChunks([delta.slice(0, 18), delta.slice(18) + done]));
    vi.stubGlobal("fetch", fetchMock);
    const onDelta = vi.fn();

    await streamAI({ mode: "chat", message: "Hi" }, { onDelta });

    expect(onDelta).toHaveBeenCalledOnce();
    expect(onDelta).toHaveBeenCalledWith("Hello");
  });

  it("reports a stream that ends before the assistant finishes", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          responseWithChunks([`data: ${JSON.stringify({ type: "delta", text: "Partial" })}\n\n`]),
        ),
    );

    await expect(streamAI({ mode: "chat", message: "Hi" }, { onDelta: vi.fn() })).rejects.toThrow(
      "The AI response ended before it was complete.",
    );
  });
});
