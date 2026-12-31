import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Brain, FileText, LoaderCircle, Send, Sparkles, Square, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { extractDocumentText } from "@/lib/documents";
import { streamAI, type AIMode } from "@/lib/ai-client";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/chat")({
  validateSearch: (search) =>
    z.object({ id: z.string().uuid().optional(), q: z.string().optional() }).parse(search),
  head: () => ({ meta: [{ title: "AI Chat — NIGHTMARE ∞" }] }),
  component: ChatPage,
});

type Message = { id: string; role: string; content: string; created_at: string };
type Attachment = { name: string; text: string };
const modes: { value: AIMode; label: string }[] = [
  { value: "chat", label: "Chat" },
  { value: "code", label: "Code" },
  { value: "website", label: "Website" },
  { value: "game", label: "Game dev" },
  { value: "debug", label: "Debug" },
  { value: "search", label: "Web search" },
];

function ChatPage() {
  const { id, q } = Route.useSearch();
  return <ChatWorkspace assistant="nightmare" id={id} query={q} />;
}

export function ChatWorkspace({
  assistant,
  id,
  query,
}: {
  assistant: "nightmare" | "nexus";
  id?: string | undefined;
  query?: string | undefined;
}) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [activeId, setActiveId] = useState(id);
  const [draft, setDraft] = useState(query ?? "");
  const [mode, setMode] = useState<AIMode>("chat");
  const [collaborate, setCollaborate] = useState(false);
  const [attachment, setAttachment] = useState<Attachment | null>(null);
  const [memoryDialogOpen, setMemoryDialogOpen] = useState(false);
  const [streamingText, setStreamingText] = useState("");
  const [sending, setSending] = useState(false);
  const [loadingFile, setLoadingFile] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setActiveId(id);
  }, [id]);
  const {
    data: messages = [],
    isLoading,
    error,
  } = useQuery({
    queryKey: ["messages", user?.id, activeId],
    enabled: Boolean(user && activeId),
    queryFn: async (): Promise<Message[]> => {
      const { data, error: queryError } = await supabase
        .from("messages")
        .select("id, role, content, created_at")
        .eq("conversation_id", activeId!)
        .order("created_at", { ascending: true });
      if (queryError) throw queryError;
      return data;
    },
  });
  const { data: memories = [] } = useQuery({
    queryKey: ["memories", user?.id],
    enabled: Boolean(user),
    queryFn: async () => {
      const { data, error: queryError } = await supabase
        .from("memories")
        .select("id, title, content, updated_at")
        .order("updated_at", { ascending: false });
      if (queryError) throw queryError;
      return data;
    },
  });
  const saveMemory = useMutation({
    mutationFn: async ({ title, content }: { title: string; content: string }) => {
      if (!user) throw new Error("Sign in to manage saved memories.");
      const { error: insertError } = await supabase.from("memories").insert({
        user_id: user.id,
        title,
        content,
      });
      if (insertError) throw insertError;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["memories", user?.id] });
      toast.success("Memory saved.");
    },
    onError: (caught) => toast.error(caught.message),
  });
  const deleteMemory = useMutation({
    mutationFn: async (memoryId: string) => {
      const { error: deleteError } = await supabase.from("memories").delete().eq("id", memoryId);
      if (deleteError) throw deleteError;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["memories", user?.id] }),
    onError: (caught) => toast.error(caught.message),
  });

  useEffect(() => {
    setDraft(query ?? "");
  }, [query]);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamingText]);
  useEffect(() => () => controller.current?.abort(), []);

  async function sendMessage(event?: React.FormEvent) {
    event?.preventDefault();
    const message = draft.trim();
    if ((!message && !attachment) || sending || !user) return;
    setSending(true);
    setStreamingText("");
    controller.current = new AbortController();
    try {
      let conversationId = activeId;
      if (!conversationId) {
        const { data, error: createError } = await supabase
          .from("conversations")
          .insert({
            user_id: user.id,
            title: (message || attachment?.name || "New transmission").slice(0, 64),
            model: assistant,
          })
          .select("id")
          .single();
        if (createError) throw createError;
        conversationId = data.id;
        setActiveId(conversationId);
        await navigate({
          to: assistant === "nexus" ? "/nexus" : "/chat",
          search: { id: conversationId },
        });
      }
      const text = message || `Analyze the attached file "${attachment?.name}".`;
      await streamAI(
        {
          mode,
          assistant,
          collaborate,
          conversationId,
          message: text,
          ...(attachment ? { documentName: attachment.name, documentText: attachment.text } : {}),
        },
        {
          signal: controller.current.signal,
          onDelta: (textDelta) => setStreamingText((current) => current + textDelta),
        },
      );
      setDraft("");
      setAttachment(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["messages", user.id, conversationId] }),
        queryClient.invalidateQueries({ queryKey: ["conversations", user.id] }),
      ]);
    } catch (caught) {
      if (caught instanceof Error && caught.name === "AbortError") return;
      toast.error(caught instanceof Error ? caught.message : "The AI request failed.");
    } finally {
      controller.current = null;
      setSending(false);
      setStreamingText("");
    }
  }

  async function chooseFile(file?: File) {
    if (!file) return;
    setLoadingFile(true);
    try {
      setAttachment({ name: file.name, text: await extractDocumentText(file) });
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : "The file could not be analyzed.");
    } finally {
      setLoadingFile(false);
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex justify-end border-b border-border/50 px-4 py-2 sm:px-8">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-xs font-semibold uppercase tracking-wider text-neon">
            {assistant === "nexus" ? "NIGHTMARE NEXUS" : "NIGHTMARE AI"}
          </span>
          {assistant === "nexus" ? (
            <Link to="/chat" search={{}}>
              <Button variant="outline" size="sm">
                Switch to NIGHTMARE AI
              </Button>
            </Link>
          ) : (
            <Link to="/nexus" search={{}}>
              <Button variant="outline" size="sm">
                Switch to NEXUS
              </Button>
            </Link>
          )}
          <Button variant="outline" size="sm" onClick={() => setMemoryDialogOpen(true)}>
            <Brain className="size-4" /> Memory controls ({memories.length})
          </Button>
        </div>
      </div>
      <div className="neon-scrollbar flex-1 overflow-y-auto px-4 py-6 sm:px-8">
        <div className="mx-auto max-w-3xl space-y-5">
          {!activeId && !messages.length && (
            <div className="py-16 text-center">
              <Sparkles className="mx-auto size-9 text-neon" />
              <h1 className="mt-4 font-display text-2xl font-semibold">
                {assistant === "nexus" ? "Connect to NIGHTMARE NEXUS" : "What are we creating?"}
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Ask a question, build something, or attach a document to analyze.
              </p>
            </div>
          )}
          {isLoading && (
            <p className="py-10 text-center text-sm text-muted-foreground">Loading conversation…</p>
          )}
          {error && (
            <p role="alert" className="py-8 text-center text-sm text-destructive">
              Conversation could not be loaded: {error.message}
            </p>
          )}
          {messages.map((message) => (
            <article
              key={message.id}
              className={`rounded-2xl border p-4 sm:p-5 ${message.role === "assistant" ? "border-primary/20 bg-card/70" : "border-border bg-secondary/40"}`}
            >
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-neon">
                {message.role === "assistant"
                  ? assistant === "nexus"
                    ? "NIGHTMARE NEXUS"
                    : "NIGHTMARE AI"
                  : "You"}
              </p>
              <div className="whitespace-pre-wrap break-words text-sm leading-7">
                {message.content}
              </div>
            </article>
          ))}
          {streamingText && (
            <article className="rounded-2xl border border-primary/20 bg-card/70 p-4 sm:p-5">
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-neon">
                {assistant === "nexus" ? "NIGHTMARE NEXUS" : "NIGHTMARE AI"}
              </p>
              <div className="whitespace-pre-wrap break-words text-sm leading-7">
                {streamingText}
              </div>
            </article>
          )}
          {sending && !streamingText && (
            <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin" />
              Thinking…
            </div>
          )}
          <div ref={endRef} />
        </div>
      </div>
      <form
        onSubmit={(event) => void sendMessage(event)}
        className="border-t border-border/70 bg-background/90 p-3 sm:p-5"
      >
        <div className="mx-auto max-w-3xl rounded-2xl border border-border bg-card/75 p-3 focus-within:border-primary/40">
          {attachment && (
            <div className="mb-3 flex items-center gap-2 rounded-lg bg-background px-3 py-2 text-xs">
              <FileText className="size-4 text-neon" />
              <span className="min-w-0 flex-1 truncate">{attachment.name}</span>
              <button
                type="button"
                onClick={() => setAttachment(null)}
                aria-label="Remove attachment"
              >
                <X className="size-4" />
              </button>
            </div>
          )}
          <textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                void sendMessage();
              }
            }}
            placeholder={`Message ${assistant === "nexus" ? "NEXUS" : "NIGHTMARE"}… (Shift+Enter for a new line)`}
            aria-label={`Message ${assistant === "nexus" ? "NIGHTMARE NEXUS" : "NIGHTMARE AI"}`}
            rows={3}
            className="w-full resize-none bg-transparent px-2 py-1 text-sm outline-none placeholder:text-muted-foreground"
          />
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
            <div className="flex min-w-0 items-center gap-2">
              <select
                aria-label="AI assistance mode"
                value={mode}
                onChange={(event) => setMode(event.target.value as AIMode)}
                className="h-9 max-w-36 rounded-md border border-input bg-background px-2 text-xs"
              >
                {modes.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
              <label
                className="flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground"
                title="Run two real server-side AI passes. This uses approximately twice as many model tokens."
              >
                <input
                  type="checkbox"
                  checked={collaborate}
                  onChange={(event) => setCollaborate(event.target.checked)}
                  disabled={sending}
                />
                Collaborate (2 passes)
              </label>
              <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md px-2 text-xs text-muted-foreground hover:bg-secondary">
                {loadingFile ? (
                  <LoaderCircle className="size-4 animate-spin" />
                ) : (
                  <FileText className="size-4" />
                )}{" "}
                Attach file
                <Input
                  type="file"
                  accept=".pdf,.txt,.md,.csv,.json,application/pdf,text/plain,text/markdown,text/csv,application/json"
                  className="sr-only"
                  disabled={loadingFile || sending}
                  onChange={(event) => {
                    void chooseFile(event.target.files?.[0]);
                    event.currentTarget.value = "";
                  }}
                />
              </label>
            </div>
            {sending ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => controller.current?.abort()}
              >
                <Square className="size-3.5" /> Stop
              </Button>
            ) : (
              <Button
                type="submit"
                size="sm"
                disabled={loadingFile || (!draft.trim() && !attachment)}
              >
                <Send className="size-3.5" /> Send
              </Button>
            )}
          </div>
        </div>
        <p className="mx-auto mt-2 max-w-3xl text-center text-[10px] text-muted-foreground">
          Conversation history and attached document text are stored in your private account.
        </p>
      </form>
      <Dialog open={memoryDialogOpen} onOpenChange={setMemoryDialogOpen}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Personal memory</DialogTitle>
            <DialogDescription>
              Saved notes are included in future AI conversations. Only your account can access
              them.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              const formElement = event.currentTarget;
              const form = new FormData(formElement);
              const title = String(form.get("title") ?? "").trim();
              const content = String(form.get("content") ?? "").trim();
              if (title && content) {
                saveMemory.mutate({ title, content }, { onSuccess: () => formElement.reset() });
              }
            }}
          >
            <Input
              name="title"
              placeholder="Memory title"
              maxLength={120}
              required
              aria-label="Memory title"
            />
            <Textarea
              name="content"
              placeholder="What should NIGHTMARE remember?"
              maxLength={2000}
              required
              aria-label="Memory content"
            />
            <DialogFooter>
              <Button type="submit" disabled={saveMemory.isPending}>
                {saveMemory.isPending ? "Saving…" : "Save memory"}
              </Button>
            </DialogFooter>
          </form>
          <div className="space-y-2">
            {memories.map((memory) => (
              <article
                key={memory.id}
                className="flex gap-3 rounded-lg border border-border/70 bg-background/50 p-3"
              >
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-medium">{memory.title}</h3>
                  <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-muted-foreground">
                    {memory.content}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Delete memory ${memory.title}`}
                  disabled={deleteMemory.isPending}
                  onClick={() => deleteMemory.mutate(memory.id)}
                >
                  <Trash2 className="size-4 text-destructive" />
                </Button>
              </article>
            ))}
            {!memories.length && (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No saved memories yet.
              </p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
