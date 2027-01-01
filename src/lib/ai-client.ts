import { supabase } from "@/integrations/supabase/client";

export type AIMode = "chat" | "code" | "website" | "game" | "debug" | "search" | "document";

export type AIStreamRequest = {
  mode: AIMode;
  assistant?: "nightmare" | "nexus";
  conversationId?: string;
  message?: string;
  prompt?: string;
  webSearch?: boolean;
  collaborate?: boolean;
  documentText?: string;
  documentName?: string;
};

export type AIStreamEvent =
  | { type: "delta"; text: string }
  | { type: "tool"; tool: "web_search"; status: "searching" | "completed" }
  | { type: "done" }
  | { type: "error"; message: string };

type StreamCallbacks = {
  onDelta: (text: string) => void;
  onTool?: (status: "searching" | "completed") => void;
  signal?: AbortSignal;
};

async function accessToken() {
  const { data } = await supabase.auth.getSession();
  if (!data.session?.access_token) throw new Error("Your session has expired. Sign in again.");
  return data.session.access_token;
}

export async function streamAI(request: AIStreamRequest, callbacks: StreamCallbacks) {
  const response = await fetch("/api/ai/stream", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${await accessToken()}` },
    body: JSON.stringify(request),
    ...(callbacks.signal ? { signal: callbacks.signal } : {}),
  });
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(payload?.error ?? "The AI service could not complete this request.");
  }
  if (!response.body) throw new Error("Streaming is unavailable in this browser.");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let receivedDone = false;
  const handleBlock = (block: string) => {
    const data = block
      .split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trimStart())
      .join("\n");
    if (!data) return;
    const event = JSON.parse(data) as AIStreamEvent;
    if (event.type === "delta") callbacks.onDelta(event.text);
    if (event.type === "tool") callbacks.onTool?.(event.status);
    if (event.type === "error") throw new Error(event.message);
    if (event.type === "done") receivedDone = true;
  };
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split(/\r?\n\r?\n/);
    buffer = blocks.pop() ?? "";
    for (const block of blocks) handleBlock(block);
  }
  buffer += decoder.decode();
  if (buffer.trim()) handleBlock(buffer);
  if (!receivedDone) throw new Error("The AI response ended before it was complete.");
}

export async function generateAIImage(input: { prompt: string; size: string }) {
  const response = await fetch("/api/image", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${await accessToken()}` },
    body: JSON.stringify(input),
  });
  const payload = (await response.json()) as { image?: string; revisedPrompt?: string; error?: string };
  if (!response.ok || !payload.image) throw new Error(payload.error ?? "Image generation failed.");
  return { image: payload.image, revisedPrompt: payload.revisedPrompt };
}

export type GeneratedGame = {
  title: string;
  summary: string;
  dimension: "2d" | "3d";
  html: string;
};

export async function generateGameProject(input: {
  prompt: string;
  existing?: GeneratedGame;
}) {
  const response = await fetch("/api/games/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${await accessToken()}` },
    body: JSON.stringify(input),
  });
  const payload = (await response.json()) as GeneratedGame & { error?: string };
  if (!response.ok) throw new Error(payload.error ?? "The game could not be generated.");
  return payload;
}

export type GeneratedAppProject = {
  title: string;
  summary: string;
  html: string;
};

export async function generateAppProject(input: {
  prompt: string;
  existing?: GeneratedAppProject;
}) {
  const response = await fetch("/api/apps/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${await accessToken()}` },
    body: JSON.stringify(input),
  });
  const payload = await response.json() as GeneratedAppProject & { error?: string };
  if (!response.ok) throw new Error(payload.error ?? "The app could not be generated.");
  return payload;
}
