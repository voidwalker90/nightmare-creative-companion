import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Code2,
  Expand,
  Gamepad2,
  LoaderCircle,
  Play,
  Plus,
  Save,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import type { DocumentRow } from "@/lib/documents";
import { generateGameProject } from "@/lib/ai-client";
import {
  deleteGameProject,
  gameProjectMime,
  parseSavedGame,
  saveGameProject,
  type SavedGame,
} from "@/lib/game-projects";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/studio")({
  head: () => ({ meta: [{ title: "Game Creator — NIGHTMARE ∞" }] }),
  component: GameCreatorPage,
});

const templates = [
  {
    title: "Neon platformer",
    prompt:
      "Create a 2D side-scrolling platform game with responsive keyboard and touch controls, collectible energy, three short levels, hazards, and a clear finish state.",
  },
  {
    title: "Dungeon quest",
    prompt:
      "Create a 2D top-down dungeon adventure with a small tile map, an NPC quest giver, enemies, health, a simple inventory, and a mission objective.",
  },
  {
    title: "Orbit arena",
    prompt:
      "Create a lightweight 3D WebGL arena game using native browser APIs only. Add player movement, one enemy, health, an objective, and restart controls.",
  },
];

function GameCreatorPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [record, setRecord] = useState<DocumentRow | undefined>();
  const [project, setProject] = useState<SavedGame | null>(null);
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);
  const previewRef = useRef<HTMLIFrameElement>(null);
  const {
    data: projects = [],
    isLoading,
    error,
  } = useQuery({
    queryKey: ["game-project-documents", user?.id],
    enabled: Boolean(user),
    queryFn: async () => {
      const { data, error: queryError } = await supabase
        .from("documents")
        .select("*")
        .eq("mime_type", gameProjectMime)
        .order("updated_at", { ascending: false });
      if (queryError) throw queryError;
      return data.map((document) => ({ document, project: parseSavedGame(document) }));
    },
  });

  function startNewGame(template?: string) {
    setRecord(undefined);
    setProject(null);
    setPrompt(template ?? "");
    setPreview(false);
  }

  async function generate() {
    const description = prompt.trim();
    if (description.length < 8 || busy) return;
    setBusy(true);
    try {
      const generated = await generateGameProject({
        prompt: description,
        ...(project ? { existing: project } : {}),
      });
      setProject({
        version: 1,
        ...generated,
        published: project?.published ?? false,
        updatedAt: new Date().toISOString(),
      });
      setPreview(true);
      toast.success(project ? "Game updated. Preview the new build." : "Playable game generated.");
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : "Game generation failed.");
    } finally {
      setBusy(false);
    }
  }

  async function save(next = project) {
    if (!next) return;
    setBusy(true);
    const updated = { ...next, updatedAt: new Date().toISOString() };
    try {
      const savedRecord = await saveGameProject(updated, record);
      setRecord(savedRecord);
      setProject(updated);
      await queryClient.invalidateQueries({ queryKey: ["game-project-documents", user?.id] });
      toast.success(updated.published ? "Game published to My Games." : "Game project saved.");
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : "The project could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(document: DocumentRow) {
    try {
      await deleteGameProject(document);
      await queryClient.invalidateQueries({ queryKey: ["game-project-documents", user?.id] });
      if (record?.id === document.id) startNewGame();
      toast.success("Game project deleted.");
    } catch (caught) {
      toast.error(
        caught instanceof Error ? caught.message : "The game project could not be deleted.",
      );
    }
  }

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await previewRef.current?.requestFullscreen();
    } catch {
      toast.error("Fullscreen preview is unavailable in this browser.");
    }
  }

  return (
    <div className="neon-scrollbar flex-1 overflow-y-auto p-5 sm:p-8">
      <div className="mx-auto max-w-7xl space-y-7">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[10px] uppercase tracking-[0.22em] text-neon">
              NIGHTMARE creation lab
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold">AI Game Creator</h1>
            <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
              Describe a game, let the real AI gateway build a self-contained playable project, then
              edit its source and preview it safely.
            </p>
          </div>
          <Button onClick={() => startNewGame()}>
            <Plus className="size-4" /> Create new game
          </Button>
        </header>

        <section className="grid gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(280px,0.6fr)]">
          <div className="glass-panel rounded-2xl p-5 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Sparkles className="size-4 text-neon" />
                <h2 className="font-display text-base font-semibold">AI Assistant</h2>
              </div>
              <div className="flex flex-wrap gap-2">
                {project && (
                  <Button size="sm" variant="outline" onClick={() => setPreview((value) => !value)}>
                    <Play className="size-3.5" />
                    {preview ? "Edit project" : "Preview game"}
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!project || busy}
                  onClick={() => void save()}
                >
                  <Save className="size-3.5" /> Save project
                </Button>
                <Button
                  size="sm"
                  disabled={busy || prompt.trim().length < 8}
                  onClick={() => void generate()}
                >
                  {busy ? (
                    <LoaderCircle className="size-4 animate-spin" />
                  ) : (
                    <Sparkles className="size-4" />
                  )}
                  {busy ? "Working…" : project ? "Regenerate / edit" : "Generate playable game"}
                </Button>
              </div>
            </div>
            <Textarea
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              placeholder="Describe gameplay, controls, levels, enemies, quests, inventory, health, art direction, and progression…"
              aria-label="Game description or requested changes"
              className="min-h-28"
              maxLength={5000}
            />
            {project && (
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <Input
                  aria-label="Game title"
                  value={project.title}
                  maxLength={100}
                  onChange={(event) => setProject({ ...project, title: event.target.value })}
                />
                <Input
                  aria-label="Game summary"
                  value={project.summary}
                  maxLength={500}
                  onChange={(event) => setProject({ ...project, summary: event.target.value })}
                  className="sm:col-span-2"
                />
              </div>
            )}
            {!project && (
              <div className="mt-5">
                <p className="mb-2 text-[10px] uppercase tracking-wider text-muted-foreground">
                  Templates — choose one to generate a real game
                </p>
                <div className="flex flex-wrap gap-2">
                  {templates.map((template) => (
                    <Button
                      key={template.title}
                      variant="outline"
                      size="sm"
                      onClick={() => setPrompt(template.prompt)}
                    >
                      {template.title}
                    </Button>
                  ))}
                </div>
              </div>
            )}
            {project && (
              <label className="mt-5 block text-xs text-muted-foreground">
                Game source (HTML, CSS and JavaScript)
                <Textarea
                  value={project.html}
                  onChange={(event) => setProject({ ...project, html: event.target.value })}
                  className="mt-2 min-h-72 resize-y font-mono text-xs leading-5"
                  spellCheck={false}
                />
              </label>
            )}
          </div>

          <aside className="glass-panel rounded-2xl p-5 sm:p-6">
            <div className="mb-4 flex items-center gap-2">
              <Gamepad2 className="size-4 text-violet" />
              <h2 className="font-display text-base font-semibold">My Games</h2>
            </div>
            {isLoading && (
              <p className="text-sm text-muted-foreground">Loading private projects…</p>
            )}
            {error && (
              <p role="alert" className="text-sm text-destructive">
                Projects could not be loaded: {error.message}
              </p>
            )}
            {!isLoading && !error && projects.length === 0 && (
              <p className="rounded-xl border border-dashed border-border p-6 text-center text-xs leading-5 text-muted-foreground">
                Your saved games will appear here. Choose a template or describe a new idea to
                begin.
              </p>
            )}
            <div className="space-y-2">
              {projects.map(({ document, project: saved }) => (
                <article
                  key={document.id}
                  className={cn(
                    "flex items-center gap-2 rounded-xl border p-3",
                    record?.id === document.id
                      ? "border-primary/40 bg-primary/5"
                      : "border-border/70 bg-background/40",
                  )}
                >
                  <button
                    className="min-w-0 flex-1 text-left"
                    onClick={() => {
                      setRecord(document);
                      setProject(saved);
                      setPrompt("");
                      setPreview(false);
                    }}
                  >
                    <span className="block truncate text-sm font-medium">{saved.title}</span>
                    <span className="mt-1 block truncate text-[10px] text-muted-foreground">
                      {saved.dimension.toUpperCase()} · {saved.published ? "Published" : "Draft"} ·{" "}
                      {new Date(saved.updatedAt).toLocaleDateString()}
                    </span>
                  </button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Play ${saved.title}`}
                    onClick={() => {
                      setRecord(document);
                      setProject(saved);
                      setPreview(true);
                    }}
                  >
                    <Play className="size-4" />
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Delete ${saved.title}`}
                    onClick={() => void remove(document)}
                  >
                    <Trash2 className="size-4 text-destructive" />
                  </Button>
                </article>
              ))}
            </div>
            {project && !project.published && (
              <Button
                className="mt-4 w-full"
                disabled={busy}
                onClick={() => {
                  const published = { ...project, published: true };
                  setProject(published);
                  setPreview(true);
                  void save(published);
                }}
              >
                <Play className="size-4" /> Publish to My Games & Play
              </Button>
            )}
            {project?.published && (
              <Button className="mt-4 w-full" onClick={() => setPreview((value) => !value)}>
                <Play className="size-4" />
                {preview ? "Return to editor" : "Play published game"}
              </Button>
            )}
          </aside>
        </section>

        {project && preview && (
          <section className="glass-panel rounded-2xl p-4 sm:p-6">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Code2 className="size-4 text-neon" />
                <h2 className="font-display text-sm font-semibold">
                  Live game preview · sandboxed
                </h2>
              </div>
              <Button variant="outline" size="sm" onClick={() => void toggleFullscreen()}>
                <Expand className="size-4" /> Full screen
              </Button>
            </div>
            <iframe
              ref={previewRef}
              title={`${project.title} game preview`}
              srcDoc={project.html}
              sandbox="allow-scripts"
              className="h-[min(70vh,720px)] w-full rounded-xl border border-border bg-white"
            />
            <p className="mt-2 text-[10px] text-muted-foreground">
              Preview code runs in an isolated iframe without access to NIGHTMARE's session,
              storage, or APIs.
            </p>
          </section>
        )}
      </div>
    </div>
  );
}
