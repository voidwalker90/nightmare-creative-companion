import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Bot, Clock3, Gamepad2, Globe2, History, Image, Search, Sparkles, Wrench } from "lucide-react";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type Activity = { id: string; kind: "chat" | "browser" | "game"; title: string; detail: string; date: string; conversationId: string | null };

export const Route = createFileRoute("/_authenticated/home")({
  head: () => ({ meta: [
    { title: "Home — NIGHTMARE ∞" },
    { name: "description", content: "Your futuristic command center for browsing, AI, games, and creation." },
    { property: "og:title", content: "NIGHTMARE ∞ Home" },
    { property: "og:description", content: "Command your digital universe from one private neural workspace." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: HomePage,
});

function HomePage() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<"web" | "ai">("web");
  const { data: activity = [], isLoading } = useQuery({
    queryKey: ["home-activity", user?.id],
    enabled: Boolean(user),
    queryFn: async (): Promise<Activity[]> => {
      if (!user) return [];
      const [conversations, history, games] = await Promise.all([
        supabase.from("conversations").select("id, title, last_message_at").order("last_message_at", { ascending: false }).limit(5),
        supabase.from("browser_history").select("id, title, url, visited_at").order("visited_at", { ascending: false }).limit(5),
        supabase.from("game_progress").select("id, game_slug, last_played_at").not("last_played_at", "is", null).order("last_played_at", { ascending: false }).limit(5),
      ]);
      if (conversations.error) throw conversations.error;
      if (history.error) throw history.error;
      if (games.error) throw games.error;
      return [
        ...conversations.data.map((item): Activity => ({ id: item.id, kind: "chat", title: item.title, detail: "AI conversation", date: item.last_message_at, conversationId: item.id })),
        ...history.data.map((item): Activity => ({ id: item.id, kind: "browser", title: item.title, detail: item.url, date: item.visited_at, conversationId: null })),
        ...games.data.map((item): Activity => ({ id: item.id, kind: "game", title: item.game_slug.replaceAll("-", " "), detail: "Recently played", date: item.last_played_at ?? "", conversationId: null })),
      ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 7);
    },
  });

  function submitSearch(event: React.FormEvent) {
    event.preventDefault();
    const value = query.trim();
    if (!value) return;
    if (mode === "ai") void navigate({ to: "/chat", search: { prompt: value } });
    else void navigate({ to: "/browser", search: { q: value } });
  }

  return <div className="neon-scrollbar flex-1 overflow-y-auto">
    <div className="relative overflow-hidden border-b border-border/60 px-5 py-10 sm:px-8 sm:py-14 lg:px-12">
      <div className="pointer-events-none absolute -right-20 -top-32 size-96 rounded-full bg-violet/10 blur-3xl" />
      <div className="pointer-events-none absolute -left-24 bottom-0 size-72 rounded-full bg-primary/5 blur-3xl" />
      <div className="relative mx-auto max-w-6xl">
        <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/5 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.22em] text-neon"><Sparkles className="size-3" /> Neural command center</div>
        <h1 className="max-w-3xl font-display text-3xl font-bold leading-tight tracking-tight sm:text-5xl">Welcome back, <span className="text-gradient">{profile?.display_name || "Operator"}</span>.</h1>
        <p className="mt-4 max-w-xl text-sm leading-6 text-muted-foreground sm:text-base">Browse the web, create with intelligence, and enter your gaming grid — all from one private workspace.</p>
        <form onSubmit={submitSearch} className="glass-panel neon-border mt-8 max-w-3xl rounded-2xl p-2">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-3 px-3"><Search className="size-5 shrink-0 text-neon" /><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={mode === "web" ? "Search the web or enter a URL" : "Ask NIGHTMARE AI anything"} className="h-11 border-0 bg-transparent px-0 text-sm shadow-none focus-visible:ring-0" aria-label="Search or ask NIGHTMARE AI" /></div>
            <div className="flex items-center gap-2 px-2 pb-1 sm:pb-0">
              <div className="flex rounded-lg bg-background/70 p-1"><button type="button" onClick={() => setMode("web")} className={cn("rounded-md px-3 py-1.5 text-xs", mode === "web" ? "bg-secondary text-foreground" : "text-muted-foreground")}>Web</button><button type="button" onClick={() => setMode("ai")} className={cn("rounded-md px-3 py-1.5 text-xs", mode === "ai" ? "bg-secondary text-foreground" : "text-muted-foreground")}>AI</button></div>
              <Button type="submit" className="gap-2 bg-primary text-primary-foreground">{mode === "web" ? "Explore" : "Ask AI"}<ArrowUpRight className="size-4" /></Button>
            </div>
          </div>
        </form>
      </div>
    </div>
    <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8 lg:px-12">
      <div className="mb-5 flex items-end justify-between"><div><p className="text-[10px] uppercase tracking-[0.22em] text-neon">Quick access</p><h2 className="mt-1 font-display text-lg font-semibold">Choose your destination</h2></div></div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { to: "/browser" as const, icon: Globe2, title: "Browser", text: "Tabs, bookmarks & web search", color: "text-violet" },
          { to: "/chat" as const, icon: Bot, title: "NIGHTMARE AI", text: "Streaming neural intelligence", color: "text-neon" },
          { to: "/games" as const, icon: Gamepad2, title: "Games", text: "Playable arcade & puzzles", color: "text-success" },
          { to: "/studio" as const, icon: Image, title: "Creation Studio", text: "Images, code & digital worlds", color: "text-warning" },
        ].map((item) => <Link key={item.to} to={item.to} className="glass-panel group rounded-2xl p-5 transition-all hover:-translate-y-1 hover:border-primary/40 hover:shadow-[0_0_30px_color-mix(in_oklab,var(--primary)_10%,transparent)]"><div className={cn("mb-5 flex size-11 items-center justify-center rounded-xl bg-background/70", item.color)}><item.icon className="size-5" /></div><div className="flex items-center justify-between"><h3 className="font-display text-sm font-semibold">{item.title}</h3><ArrowUpRight className="size-4 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-neon" /></div><p className="mt-2 text-xs leading-5 text-muted-foreground">{item.text}</p></Link>)}
      </div>
      <div className="mt-10 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <section className="glass-panel rounded-2xl p-5 sm:p-6"><div className="mb-5 flex items-center justify-between"><div className="flex items-center gap-2"><History className="size-4 text-neon" /><h2 className="font-display text-sm font-semibold">Recent activity</h2></div><Clock3 className="size-4 text-muted-foreground" /></div>
          <div className="space-y-1">{activity.map((item) => <ActivityRow key={`${item.kind}-${item.id}`} activity={item} />)}{isLoading && <p className="py-8 text-center text-sm text-muted-foreground">Loading your activity…</p>}{!isLoading && !activity.length && <div className="py-8 text-center"><p className="text-sm text-muted-foreground">Your activity timeline is ready.</p><p className="mt-1 text-xs text-muted-foreground">Start a chat, browse a site, or play a game.</p></div>}</div>
        </section>
        <section className="glass-panel relative overflow-hidden rounded-2xl p-6"><div className="absolute -right-10 -top-10 size-40 rounded-full bg-primary/10 blur-3xl" /><Bot className="size-8 text-neon" /><h2 className="mt-5 font-display text-lg font-semibold">Your AI copilot</h2><p className="mt-3 text-sm leading-6 text-muted-foreground">Research with live web search, analyze documents, write code, and build games with a real streaming AI.</p><Link to="/chat" className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-neon hover:underline">Open NIGHTMARE AI <ArrowUpRight className="size-4" /></Link><div className="mt-6 flex gap-2"><Link to="/tools" className="rounded-lg border border-border px-3 py-2 text-xs text-muted-foreground hover:border-primary/40 hover:text-foreground"><Wrench className="mr-1 inline size-3" /> Tools</Link><Link to="/memory" className="rounded-lg border border-border px-3 py-2 text-xs text-muted-foreground hover:border-primary/40 hover:text-foreground">Memory</Link></div></section>
      </div>
    </div>
  </div>;
}

function ActivityRow({ activity }: { activity: Activity }) {
  const Icon = activity.kind === "chat" ? Bot : activity.kind === "browser" ? Globe2 : Gamepad2;
  const content = <><div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-background/70 text-muted-foreground"><Icon className="size-4" /></div><div className="min-w-0 flex-1"><p className="truncate text-sm capitalize">{activity.title}</p><p className="truncate text-xs text-muted-foreground">{activity.detail}</p></div><span className="shrink-0 text-[10px] text-muted-foreground">{activity.date ? new Date(activity.date).toLocaleDateString() : ""}</span></>;
  if (activity.kind === "chat" && activity.conversationId) return <Link to="/chat/$conversationId" params={{ conversationId: activity.conversationId }} className="flex items-center gap-3 rounded-xl p-3 transition-colors hover:bg-background/60">{content}</Link>;
  return <Link to={activity.kind === "browser" ? "/browser" : "/games"} className="flex items-center gap-3 rounded-xl p-3 transition-colors hover:bg-background/60">{content}</Link>;
}
