import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Clock3,
  ExternalLink,
  Globe2,
  History,
  LoaderCircle,
  Plus,
  RotateCw,
  Search,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/components/auth-provider";
import { resolveBrowserInput, safeExternalUrl } from "@/lib/browser";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/browser")({
  validateSearch: (search) => z.object({ q: z.string().optional() }).parse(search),
  head: () => ({
    meta: [
      { title: "Browser — NIGHTMARE ∞" },
      {
        name: "description",
        content: "A private browser workspace with tabs, search, bookmarks, and history.",
      },
      { property: "og:title", content: "NIGHTMARE ∞ Browser" },
      { property: "og:description", content: "Navigate the web from your neural command center." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: BrowserPage,
});

type Tab = {
  id: string;
  title: string;
  url: string;
  input: string;
  trail: string[];
  index: number;
  reload: number;
  isLoading: boolean;
  loadError: boolean;
};
type Panel = "bookmarks" | "history" | null;

function makeTab(input?: string): Tab {
  const navigation = input ? resolveBrowserInput(input) : null;
  return {
    id: crypto.randomUUID(),
    title: navigation?.title ?? "New tab",
    url: navigation?.url ?? "",
    input: navigation?.url ?? "",
    trail: navigation ? [navigation.url] : [],
    index: navigation ? 0 : -1,
    reload: 0,
    isLoading: Boolean(navigation),
    loadError: false,
  };
}

function BrowserPage() {
  const { q } = Route.useSearch();
  return <BrowserWorkspace initialQuery={q} />;
}

export function BrowserWorkspace({ initialQuery }: { initialQuery?: string | undefined }) {
  const q = initialQuery;
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [browser, setBrowser] = useState(() => {
    const tab = makeTab(q);
    return { tabs: [tab], activeId: tab.id };
  });
  const [panel, setPanel] = useState<Panel>(null);
  const lastRouteQuery = useRef(q);
  const active =
    browser.tabs.find((tab) => tab.id === browser.activeId) ?? browser.tabs[0] ?? makeTab();
  const { data: bookmarks = [] } = useQuery({
    queryKey: ["bookmarks", user?.id],
    enabled: Boolean(user),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("bookmarks")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const { data: history = [] } = useQuery({
    queryKey: ["browser-history", user?.id],
    enabled: Boolean(user),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("browser_history")
        .select("*")
        .order("visited_at", { ascending: false })
        .limit(60);
      if (error) throw error;
      return data;
    },
  });

  function updateActive(update: (tab: Tab) => Tab) {
    setBrowser((current) => ({
      ...current,
      tabs: current.tabs.map((tab) => (tab.id === current.activeId ? update(tab) : tab)),
    }));
  }
  const recordVisit = useCallback(
    async (url: string, title: string) => {
      if (!user) return;
      const { error } = await supabase
        .from("browser_history")
        .insert({ user_id: user.id, url, title });
      if (error) toast.error("History could not be saved.");
      else await queryClient.invalidateQueries({ queryKey: ["browser-history"] });
    },
    [queryClient, user],
  );

  useEffect(() => {
    if (q === lastRouteQuery.current) return;
    lastRouteQuery.current = q;
    if (!q) return;
    try {
      const navigation = resolveBrowserInput(q);
      setBrowser((current) => ({
        ...current,
        tabs: current.tabs.map((tab) =>
          tab.id === current.activeId
            ? {
                ...tab,
                url: navigation.url,
                input: navigation.url,
                title: navigation.title,
                trail: [...tab.trail.slice(0, tab.index + 1), navigation.url],
                index: tab.index + 1,
                isLoading: true,
                loadError: false,
              }
            : tab,
        ),
      }));
      void recordVisit(navigation.url, navigation.title);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Invalid web address.");
    }
  }, [q, recordVisit]);
  function navigateActive(value: string, record = true) {
    try {
      const navigation = resolveBrowserInput(value);
      updateActive((tab) => ({
        ...tab,
        url: navigation.url,
        input: navigation.url,
        title: navigation.title,
        trail: [...tab.trail.slice(0, tab.index + 1), navigation.url],
        index: tab.index + 1,
        isLoading: true,
        loadError: false,
      }));
      if (record) void recordVisit(navigation.url, navigation.title);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Invalid web address.");
    }
  }
  function openTab() {
    const tab = makeTab();
    setBrowser((current) => ({ tabs: [...current.tabs, tab], activeId: tab.id }));
  }
  function closeTab(id: string) {
    setBrowser((current) => {
      if (current.tabs.length === 1) {
        const tab = makeTab();
        return { tabs: [tab], activeId: tab.id };
      }
      const index = current.tabs.findIndex((tab) => tab.id === id);
      const tabs = current.tabs.filter((tab) => tab.id !== id);
      const activeId =
        current.activeId === id
          ? (tabs[Math.max(0, index - 1)]?.id ?? tabs[0]?.id ?? "")
          : current.activeId;
      return { tabs, activeId };
    });
  }
  function goHistory(direction: -1 | 1) {
    const target = active.trail[active.index + direction];
    if (!target) return;
    updateActive((tab) => {
      const nextIndex = tab.index + direction;
      const url = tab.trail[nextIndex];
      return url
        ? {
            ...tab,
            url,
            input: url,
            index: nextIndex,
            title: resolveBrowserInput(url).title,
            isLoading: true,
            loadError: false,
          }
        : tab;
    });
  }
  async function toggleBookmark() {
    if (!user || !active.url) return;
    const existing = bookmarks.find((bookmark) => bookmark.url === active.url);
    const result = existing
      ? await supabase.from("bookmarks").delete().eq("id", existing.id)
      : await supabase
          .from("bookmarks")
          .insert({ user_id: user.id, title: active.title, url: active.url });
    if (result.error) toast.error(result.error.message);
    else {
      await queryClient.invalidateQueries({ queryKey: ["bookmarks"] });
      toast.success(existing ? "Bookmark removed." : "Bookmark saved.");
    }
  }
  async function clearHistory() {
    if (!user) return;
    const { error } = await supabase.from("browser_history").delete().eq("user_id", user.id);
    if (error) toast.error(error.message);
    else {
      await queryClient.invalidateQueries({ queryKey: ["browser-history"] });
      toast.success("Browsing history cleared.");
    }
  }
  const bookmarked = bookmarks.some((bookmark) => bookmark.url === active.url);
  const suggestions = [
    ...new Set([...bookmarks.map((bookmark) => bookmark.url), ...history.map((item) => item.url)]),
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-background">
      <div className="flex items-center gap-1 overflow-x-auto border-b border-border/70 bg-card/35 px-2 pt-2">
        {browser.tabs.map((tab) => (
          <div
            key={tab.id}
            className={cn(
              "group flex min-w-36 max-w-56 flex-1 items-center gap-2 rounded-t-lg border-b-2 px-3 py-2.5 text-xs",
              tab.id === active.id
                ? "border-primary bg-background text-foreground"
                : "border-transparent text-muted-foreground hover:bg-background/50",
            )}
          >
            <button
              className="flex min-w-0 flex-1 items-center gap-2 text-left"
              onClick={() => setBrowser((current) => ({ ...current, activeId: tab.id }))}
            >
              <Globe2 className="size-3.5 shrink-0" />
              <span className="truncate">{tab.title}</span>
            </button>
            <button
              onClick={() => closeTab(tab.id)}
              className="rounded p-0.5 opacity-50 hover:bg-secondary hover:opacity-100"
              aria-label={`Close ${tab.title}`}
            >
              <X className="size-3" />
            </button>
          </div>
        ))}
        <Button variant="ghost" size="icon-sm" onClick={openTab} aria-label="New browser tab">
          <Plus className="size-4" />
        </Button>
      </div>
      <div className="flex flex-col gap-2 border-b border-border/70 bg-card/25 p-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon-sm"
            disabled={active.index <= 0}
            onClick={() => goHistory(-1)}
            aria-label="Go back"
          >
            <ArrowLeft className="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            disabled={active.index >= active.trail.length - 1}
            onClick={() => goHistory(1)}
            aria-label="Go forward"
          >
            <ArrowRight className="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() =>
              updateActive((tab) => ({
                ...tab,
                reload: tab.reload + 1,
                isLoading: true,
                loadError: false,
              }))
            }
            aria-label="Reload page"
          >
            <RotateCw className="size-4" />
          </Button>
        </div>
        <form
          className="flex min-w-0 flex-1 items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            navigateActive(active.input);
          }}
        >
          <div className="flex min-w-0 flex-1 items-center rounded-lg border border-input bg-background px-3">
            <Search className="size-4 shrink-0 text-muted-foreground" />
            <Input
              value={active.input}
              onChange={(event) => updateActive((tab) => ({ ...tab, input: event.target.value }))}
              list="browser-address-suggestions"
              className="border-0 bg-transparent shadow-none focus-visible:ring-0"
              placeholder="Search DuckDuckGo or enter a URL"
              aria-label="Browser address and search"
            />
            <datalist id="browser-address-suggestions">
              {suggestions.slice(0, 30).map((suggestion) => (
                <option key={suggestion} value={suggestion} />
              ))}
            </datalist>
          </div>
          <Button type="submit" size="sm" className="hidden sm:inline-flex">
            Go
          </Button>
        </form>
        <div className="flex items-center justify-end gap-1">
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => void toggleBookmark()}
            disabled={!active.url}
            aria-label={bookmarked ? "Remove bookmark" : "Save bookmark"}
            className={bookmarked ? "text-neon" : ""}
          >
            <Star className={cn("size-4", bookmarked && "fill-current")} />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => setPanel(panel === "bookmarks" ? null : "bookmarks")}
            aria-label="Show bookmarks"
          >
            <Bookmark className="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => setPanel(panel === "history" ? null : "history")}
            aria-label="Show browsing history"
          >
            <History className="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            disabled={!active.url}
            onClick={() => {
              if (active.url)
                window.open(safeExternalUrl(active.url), "_blank", "noopener,noreferrer");
            }}
            aria-label="Open page in a new browser tab"
          >
            <ExternalLink className="size-4" />
          </Button>
        </div>
      </div>
      <div className="relative flex min-h-0 flex-1">
        <div className="min-w-0 flex-1 bg-background">
          {active.url ? (
            <>
              <iframe
                key={`${active.id}-${active.url}-${active.reload}`}
                src={active.url}
                title={active.title}
                className="h-full w-full border-0 bg-white"
                sandbox="allow-scripts allow-forms allow-popups"
                allowFullScreen
                onLoad={() =>
                  updateActive((tab) => ({ ...tab, isLoading: false, loadError: false }))
                }
                onError={() => {
                  updateActive((tab) => ({ ...tab, isLoading: false, loadError: true }));
                  toast.error(
                    "This site blocked in-app display. Open it in a normal browser tab instead.",
                  );
                }}
              />
              {active.isLoading && (
                <div className="absolute left-1/2 top-4 z-10 flex -translate-x-1/2 items-center gap-2 rounded-full border border-border bg-background/95 px-4 py-2 text-xs shadow-xl">
                  <LoaderCircle className="size-4 animate-spin text-neon" />
                  Loading website…
                </div>
              )}
              {active.loadError && (
                <div className="absolute inset-0 flex items-center justify-center bg-background/95 p-6 text-center">
                  <div>
                    <Globe2 className="mx-auto size-9 text-neon" />
                    <p className="mt-3 font-medium">This site cannot be displayed here</p>
                    <p className="mt-2 text-sm text-muted-foreground">
                      Some websites block embedded browsers. Continue in a normal browser tab.
                    </p>
                    <Button
                      className="mt-4"
                      onClick={() =>
                        window.open(safeExternalUrl(active.url), "_blank", "noopener,noreferrer")
                      }
                    >
                      <ExternalLink className="size-4" /> Open externally
                    </Button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <NewTabPage onNavigate={navigateActive} />
          )}
        </div>
        {panel && (
          <aside className="neon-scrollbar absolute inset-y-0 right-0 z-20 w-full max-w-sm overflow-y-auto border-l border-border bg-sidebar p-4 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                {panel === "bookmarks" ? (
                  <Bookmark className="size-4 text-neon" />
                ) : (
                  <History className="size-4 text-neon" />
                )}
                <h2 className="font-display text-sm font-semibold">
                  {panel === "bookmarks" ? "Bookmarks" : "Browsing history"}
                </h2>
              </div>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => setPanel(null)}
                aria-label="Close side panel"
              >
                <X className="size-4" />
              </Button>
            </div>
            {panel === "history" && history.length > 0 && (
              <Button
                variant="outline"
                size="sm"
                className="mb-4 w-full"
                onClick={() => void clearHistory()}
              >
                <Trash2 className="size-3.5" /> Clear history
              </Button>
            )}
            <div className="space-y-2">
              {(panel === "bookmarks" ? bookmarks : history).map((item) => (
                <button
                  key={item.id}
                  className="w-full rounded-xl border border-border/70 bg-background/50 p-3 text-left hover:border-primary/40"
                  onClick={() => {
                    navigateActive(item.url);
                    setPanel(null);
                  }}
                >
                  <p className="truncate text-sm">{item.title}</p>
                  <p className="mt-1 truncate text-xs text-muted-foreground">{item.url}</p>
                  {"visited_at" in item && (
                    <p className="mt-2 text-[10px] text-muted-foreground">
                      {new Date(item.visited_at).toLocaleString()}
                    </p>
                  )}
                </button>
              ))}
              {!(panel === "bookmarks" ? bookmarks : history).length && (
                <div className="py-12 text-center">
                  <Clock3 className="mx-auto size-7 text-muted-foreground" />
                  <p className="mt-3 text-sm text-muted-foreground">Nothing here yet.</p>
                </div>
              )}
            </div>
          </aside>
        )}
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-border/60 px-4 py-2 text-[10px] text-muted-foreground">
        <span className="truncate">
          Search uses DuckDuckGo. Some sites block embedded viewing; open those externally.
        </span>
        <span className="hidden shrink-0 uppercase tracking-wider text-success sm:inline">
          Secure connection
        </span>
      </div>
    </div>
  );
}

function NewTabPage({ onNavigate }: { onNavigate: (value: string) => void }) {
  const [value, setValue] = useState("");
  const shortcuts = [
    { name: "Google", url: "https://www.google.com" },
    { name: "Wikipedia", url: "https://www.wikipedia.org" },
    { name: "GitHub", url: "https://github.com" },
    { name: "YouTube", url: "https://www.youtube.com" },
  ];
  return (
    <div className="grid-bg flex h-full items-center justify-center overflow-y-auto p-6">
      <div className="w-full max-w-2xl text-center">
        <Globe2 className="mx-auto size-12 text-violet" />
        <h1 className="mt-5 font-display text-2xl font-bold">Where to, Operator?</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Search with DuckDuckGo or enter an authorized HTTP/HTTPS address.
        </p>
        <form
          className="neon-border mt-7 flex rounded-xl bg-card p-2"
          onSubmit={(event) => {
            event.preventDefault();
            onNavigate(value);
          }}
        >
          <Input
            value={value}
            onChange={(event) => setValue(event.target.value)}
            placeholder="Search or enter URL"
            className="border-0 bg-transparent shadow-none focus-visible:ring-0"
            aria-label="New tab search"
          />
          <Button type="submit">Navigate</Button>
        </form>
        <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {shortcuts.map((shortcut) => (
            <button
              key={shortcut.url}
              onClick={() => onNavigate(shortcut.url)}
              className="glass-panel rounded-xl p-4 text-sm transition-colors hover:border-primary/40"
            >
              <Globe2 className="mx-auto mb-2 size-5 text-muted-foreground" />
              {shortcut.name}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
