import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Code2,
  Copy,
  Download,
  Eye,
  LoaderCircle,
  Plus,
  Redo2,
  Save,
  Sparkles,
  Trash2,
  Undo2,
} from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import type { DocumentRow } from "@/lib/documents";
import { generateAppProject } from "@/lib/ai-client";
import {
  appProjectMime,
  deleteAppProject,
  parseSavedAppProject,
  saveAppProject,
  savedAppProjectSchema,
  type SavedAppProject,
} from "@/lib/app-projects";

export const Route = createFileRoute("/_authenticated/app-creator")({
  head: () => ({ meta: [{ title: "AI App Creator — NIGHTMARE" }] }),
  component: AppCreatorPage,
});

const prompts = [
  "Create an accessible calculator with keyboard input, clear controls, and calculation history.",
  "Create a music library interface with search, playlists, queue controls, and a responsive player UI.",
  "Create a task planner with categories, completion filters, and locally managed sample tasks.",
];

type SavedAppEntry = {
  document: DocumentRow;
  project: SavedAppProject | null;
  invalid: boolean;
};

function AppCreatorPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const previewRef = useRef<HTMLIFrameElement>(null);
  const codeHistory = useRef<string[]>([]);
  const historyIndex = useRef(-1);
  const [record, setRecord] = useState<DocumentRow | undefined>();
  const [project, setProject] = useState<SavedAppProject | null>(null);
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<"preview" | "code">("preview");

  const projects = useQuery({
    queryKey: ["private-app-projects", user?.id],
    enabled: Boolean(user),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("documents")
        .select("id,user_id,storage_path,name,mime_type,size_bytes,extracted_text,created_at")
        .eq("mime_type", appProjectMime)
        .order("created_at", { ascending: false })
        .limit(30);
      if (error) throw error;
      return data.flatMap<SavedAppEntry>((document) => {
        try {
          return [{ document, project: parseSavedAppProject(document), invalid: false }];
        } catch (caught) {
          console.error("[NIGHTMARE App Creator] A saved app project could not be parsed.", caught);
          return [{ document, project: null, invalid: true }];
        }
      });
    },
  });

  function resetHistory(html = "") {
    codeHistory.current = html ? [html] : [];
    historyIndex.current = html ? 0 : -1;
  }

  function createNew() {
    setRecord(undefined);
    setProject(null);
    setPrompt("");
    setView("preview");
    resetHistory();
  }

  async function generate() {
    if (busy || prompt.trim().length < 8) return;
    setBusy(true);
    try {
      const generated = await generateAppProject({
        prompt: prompt.trim(),
        ...(project ? { existing: { title: project.title, summary: project.summary, html: project.html } } : {}),
      });
      const next: SavedAppProject = {
        version: 1,
        ...generated,
        updatedAt: new Date().toISOString(),
      };
      const validated = savedAppProjectSchema.parse(next);
      setProject(validated);
      resetHistory(validated.html);
      setView("preview");
      toast.success(project ? "App updated. Check the sandboxed preview." : "Web app generated.");
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : "App generation failed.");
    } finally {
      setBusy(false);
    }
  }

  function editSource(html: string) {
    if (!project || html === project.html) return;
    const nextHistory = codeHistory.current.slice(0, historyIndex.current + 1);
    nextHistory.push(html);
    codeHistory.current = nextHistory.slice(-40);
    historyIndex.current = codeHistory.current.length - 1;
    setProject({ ...project, html, updatedAt: new Date().toISOString() });
  }

  function moveHistory(direction: -1 | 1) {
    const nextIndex = historyIndex.current + direction;
    const html = codeHistory.current[nextIndex];
    if (!project || html === undefined) return;
    historyIndex.current = nextIndex;
    setProject({ ...project, html, updatedAt: new Date().toISOString() });
  }

  async function save() {
    if (!project || busy) return;
    setBusy(true);
    try {
      const next = savedAppProjectSchema.parse({ ...project, updatedAt: new Date().toISOString() });
      const saved = await saveAppProject(next, record);
      setRecord(saved);
      setProject(next);
      await queryClient.invalidateQueries({ queryKey: ["private-app-projects", user?.id] });
      toast.success("Private app project saved.");
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : "The app project could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  function openProject(document: DocumentRow) {
    try {
      const saved = parseSavedAppProject(document);
      setRecord(document);
      setProject(saved);
      setPrompt("");
      setView("preview");
      resetHistory(saved.html);
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : "This project could not be opened.");
    }
  }

  async function duplicateProject(entry: { document: DocumentRow; project: SavedAppProject | null }) {
    if (!entry.project) return;
    try {
      const duplicate = { ...entry.project, title: `${entry.project.title} Copy`.slice(0, 100), updatedAt: new Date().toISOString() };
      const saved = await saveAppProject(duplicate);
      setRecord(saved);
      setProject(duplicate);
      await queryClient.invalidateQueries({ queryKey: ["private-app-projects", user?.id] });
      toast.success("Private project duplicated.");
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : "The project could not be duplicated.");
    }
  }

  async function removeProject(document: DocumentRow) {
    try {
      await deleteAppProject(document);
      await queryClient.invalidateQueries({ queryKey: ["private-app-projects", user?.id] });
      if (record?.id === document.id) createNew();
      toast.success("Private project deleted.");
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : "The project could not be deleted.");
    }
  }

  async function playFullscreen() {
    try {
      await previewRef.current?.requestFullscreen();
    } catch {
      toast.error("Fullscreen preview is unavailable in this browser.");
    }
  }

  function exportProject(kind: "html" | "json") {
    if (!project) return;
    const content = kind === "html" ? project.html : JSON.stringify(project, null, 2);
    const mime = kind === "html" ? "text/html" : "application/json";
    const url = URL.createObjectURL(new Blob([content], { type: mime }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${project.title.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "nightmare-app"}.${kind}`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const invalidProjects = projects.data?.filter((entry) => entry.invalid).length ?? 0;

  return (
    <div className="neon-scrollbar flex-1 overflow-y-auto p-4 sm:p-7">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[10px] uppercase tracking-[0.22em] text-neon">NIGHTMARE creation lab</p>
            <h1 className="mt-1 font-display text-2xl font-bold">AI App Creator</h1>
            <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
              Generate self-contained web apps with NIGHTMARE AI, edit source, preview in a restricted sandbox,
              and save privately. APK builds and public publishing are not provided.
            </p>
          </div>
          <Button variant="outline" onClick={createNew}><Plus className="size-4" /> New app</Button>
        </header>

        <section className="glass-panel grid gap-4 rounded-2xl p-4 lg:grid-cols-[minmax(0,1fr)_minmax(280px,0.8fr)] sm:p-5">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="size-4 text-neon" />
                <h2 className="font-display text-sm font-semibold">Describe your app</h2>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" disabled={historyIndex.current <= 0} onClick={() => moveHistory(-1)}>
                  <Undo2 className="size-3.5" /> Undo
                </Button>
                <Button size="sm" variant="outline" disabled={historyIndex.current >= codeHistory.current.length - 1} onClick={() => moveHistory(1)}>
                  <Redo2 className="size-3.5" /> Redo
                </Button>
              </div>
            </div>
            <Textarea
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              placeholder="Describe screens, navigation, controls, data, and visual style…"
              aria-label="Application requirements"
              maxLength={5000}
              className="min-h-28"
            />
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => void generate()} disabled={busy || prompt.trim().length < 8}>
                {busy ? <LoaderCircle className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
                {busy ? "Generating…" : project ? "Regenerate / add feature" : "Generate web app"}
              </Button>
              <Button variant="outline" onClick={() => void save()} disabled={!project || busy}>
                <Save className="size-4" /> Save privately
              </Button>
              {project && (
                <>
                  <Button size="sm" variant="outline" onClick={() => exportProject("html")}><Download className="size-3.5" /> Export HTML</Button>
                  <Button size="sm" variant="outline" onClick={() => exportProject("json")}><Download className="size-3.5" /> Export project</Button>
                </>
              )}
            </div>
            {!project && (
              <div className="flex flex-wrap gap-2">
                {prompts.map((sample) => (
                  <Button key={sample} size="sm" variant="ghost" onClick={() => setPrompt(sample)}>
                    {sample.split(" ").slice(0, 4).join(" ")}…
                  </Button>
                ))}
              </div>
            )}
            {project && (
              <div className="grid gap-3 sm:grid-cols-3">
                <Input aria-label="App title" value={project.title} maxLength={100} onChange={(event) => setProject({ ...project, title: event.target.value })} />
                <Input aria-label="App description" value={project.summary} maxLength={500} onChange={(event) => setProject({ ...project, summary: event.target.value })} className="sm:col-span-2" />
              </div>
            )}
          </div>

          <div className="min-h-80 overflow-hidden rounded-xl border border-border/70 bg-background">
            <div className="flex items-center justify-between border-b border-border/70 px-3 py-2">
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setView("preview")} className={view === "preview" ? "text-xs font-semibold text-neon" : "text-xs text-muted-foreground"}>
                  <Eye className="mr-1 inline size-3.5" /> Preview
                </button>
                <button type="button" onClick={() => setView("code")} className={view === "code" ? "text-xs font-semibold text-neon" : "text-xs text-muted-foreground"}>
                  <Code2 className="mr-1 inline size-3.5" /> Code
                </button>
              </div>
              <Button size="sm" variant="ghost" disabled={!project} onClick={() => void playFullscreen()}>Full screen</Button>
            </div>
            {!project ? (
              <div className="flex min-h-72 items-center justify-center p-6 text-center text-xs text-muted-foreground">
                Generate or open a private project to preview and edit it.
              </div>
            ) : view === "preview" ? (
              <iframe
                ref={previewRef}
                title={`${project.title} sandboxed preview`}
                srcDoc={project.html}
                sandbox="allow-scripts"
                referrerPolicy="no-referrer"
                className="min-h-72 w-full bg-white"
              />
            ) : (
              <Textarea
                value={project.html}
                onChange={(event) => editSource(event.target.value)}
                className="min-h-72 resize-y rounded-none border-0 font-mono text-[10px] leading-4"
                aria-label="Web application source code"
                spellCheck={false}
              />
            )}
          </div>
        </section>

        <section aria-labelledby="my-app-projects" className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 id="my-app-projects" className="font-display text-sm font-semibold">My private projects</h2>
            <span className="text-[10px] text-muted-foreground">Stored in your protected documents</span>
          </div>
          {projects.isLoading ? (
            <div className="flex justify-center py-8"><LoaderCircle className="size-4 animate-spin text-neon" /></div>
          ) : projects.error ? (
            <p role="alert" className="text-sm text-destructive">{projects.error.message}</p>
          ) : (
            <>
              {invalidProjects > 0 && <p role="status" className="text-[10px] text-warning">{invalidProjects} saved project(s) could not be parsed and were not opened.</p>}
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {(projects.data ?? []).filter((entry) => entry.project).map((entry) => (
                  <article key={entry.document.id} className="glass-panel flex min-w-0 items-center gap-3 rounded-xl p-3">
                    <Code2 className="size-5 shrink-0 text-violet" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold">{entry.project!.title}</p>
                      <p className="truncate text-[10px] text-muted-foreground">{entry.project!.summary}</p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <Button size="icon-sm" variant="ghost" aria-label={`Open ${entry.project!.title}`} onClick={() => openProject(entry.document)}><Eye className="size-3.5" /></Button>
                      <Button size="icon-sm" variant="ghost" aria-label={`Duplicate ${entry.project!.title}`} onClick={() => void duplicateProject(entry)}><Copy className="size-3.5" /></Button>
                      <Button size="icon-sm" variant="ghost" aria-label={`Delete ${entry.project!.title}`} onClick={() => void removeProject(entry.document)}><Trash2 className="size-3.5 text-destructive" /></Button>
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
