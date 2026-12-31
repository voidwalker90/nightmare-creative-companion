import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AppWindow, Download, ExternalLink, Gamepad2, LoaderCircle, Pin, Search, Store, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fetchAppCatalog } from "@/lib/catalog-client";
import {
  appCategories,
  googlePlayApps,
  googlePlayListingUrl,
  microsoftStoreSearchUrl,
  readPinnedApps,
  readPinnedPlayIds,
  searchGooglePlayUrl,
  sortAppListings,
  writePinnedApps,
  writePinnedPlayIds,
  type GooglePlayApp,
} from "@/lib/app-store";
import type { AppCatalogItem } from "@/lib/app-catalog.server";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export const Route = createFileRoute("/_authenticated/app-store")({
  head: () => ({ meta: [{ title: "NIGHTMARE App Store" }] }),
  component: AppStorePage,
});

function AppStorePage() {
  const [input, setInput] = useState("popular apps");
  const [term, setTerm] = useState("popular apps");
  const [sort, setSort] = useState<"match" | "rating" | "recent">("match");
  const [pinned, setPinned] = useState<AppCatalogItem[]>([]);
  const [pinnedPlayIds, setPinnedPlayIds] = useState<string[]>([]);
  const [playTerm, setPlayTerm] = useState("");
  const [playCategory, setPlayCategory] = useState("Popular Apps");
  const [deviceKind, setDeviceKind] = useState("Checking device…");
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [installedAsPWA, setInstalledAsPWA] = useState(false);
  const query = useQuery({
    queryKey: ["app-store-search", term],
    queryFn: () => fetchAppCatalog(term),
    staleTime: 30 * 60_000,
    gcTime: 60 * 60_000,
    retry: 1,
  });

  useEffect(() => {
    setPinned(readPinnedApps());
    setPinnedPlayIds(readPinnedPlayIds());
    setDeviceKind(/CrOS/i.test(navigator.userAgent) ? "Chromebook / ChromeOS" : /Android/i.test(navigator.userAgent) ? "Android device" : "This browser");
    setInstalledAsPWA(
      window.matchMedia("(display-mode: standalone)").matches ||
        Boolean((navigator as Navigator & { standalone?: boolean }).standalone),
    );
    const captureInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    const onAppInstalled = () => setInstalledAsPWA(true);
    window.addEventListener("beforeinstallprompt", captureInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", captureInstallPrompt);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  const listings = useMemo(
    () => sortAppListings(query.data?.results ?? [], sort),
    [query.data?.results, sort],
  );
  const playListings = useMemo(() => {
    const category = playCategory === "Popular Apps" ? "" : playCategory;
    const search = playTerm.trim().toLowerCase();
    return googlePlayApps.filter((app) =>
      (!category || app.category === category) &&
      (!search || `${app.name} ${app.developer} ${app.category}`.toLowerCase().includes(search)),
    );
  }, [playCategory, playTerm]);

  function search(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = input.trim();
    if (next.length < 2) {
      toast.error("Enter at least two characters.");
      return;
    }
    setTerm(next);
    setPlayTerm(next.toLowerCase() === "popular apps" ? "" : next);
    setPlayCategory("Popular Apps");
  }

  function selectCategory(category: (typeof appCategories)[number]) {
    setInput(category.search);
    setTerm(category.search);
    setPlayTerm("");
    setPlayCategory(category.name);
  }

  function togglePin(app: AppCatalogItem) {
    const next = pinned.some((item) => item.id === app.id)
      ? pinned.filter((item) => item.id !== app.id)
      : [app, ...pinned].slice(0, 50);
    try {
      writePinnedApps(next);
      setPinned(next);
      toast.success(next.some((item) => item.id === app.id) ? "Added to My Apps shortcuts." : "Removed from My Apps shortcuts.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Pinned apps could not be saved.");
    }
  }

  function togglePlayPin(app: GooglePlayApp) {
    const next = pinnedPlayIds.includes(app.id)
      ? pinnedPlayIds.filter((id) => id !== app.id)
      : [app.id, ...pinnedPlayIds];
    try {
      writePinnedPlayIds(next);
      setPinnedPlayIds(next);
      toast.success(next.includes(app.id) ? "Added to My Apps shortcuts." : "Removed from My Apps shortcuts.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The shortcut could not be saved.");
    }
  }

  async function installNightmarePWA() {
    if (!installPrompt) return;
    try {
      await installPrompt.prompt();
      const result = await installPrompt.userChoice;
      if (result.outcome === "accepted") setInstalledAsPWA(true);
    } catch (error) {
      console.error("[NIGHTMARE App Store] PWA installation prompt failed.", error);
      toast.error("The browser could not open its install prompt.");
    } finally {
      setInstallPrompt(null);
    }
  }

  return (
    <div className="neon-scrollbar flex-1 overflow-y-auto p-5 sm:p-8">
      <div className="mx-auto max-w-7xl space-y-7">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[10px] uppercase tracking-[0.22em] text-neon">Official store discovery</p>
            <h1 className="mt-1 font-display text-2xl font-bold">NIGHTMARE App Store</h1>
            <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
              Browse verified Google Play links and live Apple App Store metadata. Native installations
              and purchases stay inside the official operating-system store.
            </p>
          </div>
          <form onSubmit={search} className="flex w-full gap-2 sm:max-w-md">
            <label className="sr-only" htmlFor="app-search">Search applications</label>
            <Input id="app-search" value={input} onChange={(event) => setInput(event.target.value)} maxLength={100} />
            <Button type="submit" disabled={query.isFetching}>
              {query.isFetching ? <LoaderCircle className="size-4 animate-spin" /> : <Search className="size-4" />}
              Search
            </Button>
          </form>
        </header>

        <section className="glass-panel flex flex-wrap items-center gap-4 rounded-2xl p-4 sm:p-5" aria-label="Progressive web app installation">
          <div className="flex size-11 items-center justify-center rounded-xl bg-secondary text-neon">
            <Download className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-sm font-semibold">Install NIGHTMARE as a PWA</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Web browsers only install a site for its own origin. External PWAs must be installed from their official websites or browser menus.
            </p>
          </div>
          {installedAsPWA ? (
            <span className="text-xs text-success">NIGHTMARE is running as an installed web app</span>
          ) : installPrompt ? (
            <Button onClick={() => void installNightmarePWA()}>Install NIGHTMARE</Button>
          ) : (
            <span className="text-[10px] text-muted-foreground">
              If supported, use this browser’s “Install app” or “Add to Home Screen” menu.
            </span>
          )}
        </section>

        <section aria-labelledby="store-categories">
          <div className="mb-3 flex items-center gap-2">
            <Store className="size-4 text-violet" />
            <h2 id="store-categories" className="font-display text-sm font-semibold">Categories</h2>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-2">
            {appCategories.map((category) => (
              <Button
                key={category.name}
                size="sm"
                variant={term === category.search ? "default" : "outline"}
                onClick={() => selectCategory(category)}
                className="shrink-0"
              >
                {category.name}
              </Button>
            ))}
          </div>
        </section>

        <section aria-labelledby="play-listings" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="play-listings" className="font-display text-base font-semibold">Google Play applications</h2>
              <p className="mt-1 text-[10px] text-muted-foreground">
                {deviceKind}: Google Play checks each listing’s compatibility on the device.
                NIGHTMARE cannot inspect native installation status or school restrictions.
              </p>
            </div>
            <a
              href={searchGooglePlayUrl(playTerm || playCategory)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs text-neon hover:underline"
            >
              Search Google Play <ExternalLink className="size-3.5" />
            </a>
          </div>
          {playListings.length ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {playListings.map((app) => (
                <article key={app.id} className="glass-panel flex min-w-0 flex-col rounded-2xl p-4">
                  <div className="flex items-start gap-3">
                    <div aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-secondary text-neon">
                      <Gamepad2 className="size-6" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-semibold">{app.name}</h3>
                      <p className="mt-1 text-[10px] text-muted-foreground">{app.developer} · {app.category}</p>
                    </div>
                    <span className={app.installPrice === "paid"
                      ? "rounded-full bg-warning/15 px-2 py-1 text-[9px] font-bold text-warning"
                      : "rounded-full bg-success/15 px-2 py-1 text-[9px] font-bold text-success"}
                    >
                      {app.installPrice === "paid" ? "PAID" : "FREE"}
                    </span>
                  </div>
                  <p className="mt-3 min-h-10 text-xs leading-5 text-muted-foreground">{app.description}</p>
                  <p className="mt-2 text-[10px] text-muted-foreground">{app.priceNote}</p>
                  <p className="mt-2 text-[9px] text-muted-foreground">
                    Google Play shows the official icon, rating, compatibility, and current regional price on its listing.
                  </p>
                  <div className="mt-auto flex flex-wrap gap-2 pt-4">
                    <Button asChild size="sm">
                      <a href={googlePlayListingUrl(app)} target="_blank" rel="noopener noreferrer">
                        {app.installPrice === "paid" ? "Buy on Google Play" : "Install on Google Play"}
                        <ExternalLink className="size-3.5" />
                      </a>
                    </Button>
                    {app.launchUrl && (
                      <Button asChild size="sm" variant="outline">
                        <a href={app.launchUrl} target="_blank" rel="noopener noreferrer">
                          Open app/site <ExternalLink className="size-3.5" />
                        </a>
                      </Button>
                    )}
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`${pinnedPlayIds.includes(app.id) ? "Remove" : "Pin"} ${app.name}`}
                      onClick={() => togglePlayPin(app)}
                    >
                      <Pin className={pinnedPlayIds.includes(app.id) ? "size-4 fill-current text-neon" : "size-4"} />
                    </Button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="glass-panel rounded-xl p-5 text-sm text-muted-foreground">
              No curated Google Play listing is available in this category. Use the official Play search link above.
            </div>
          )}
        </section>

        <section className="glass-panel flex flex-wrap items-center gap-4 rounded-2xl p-4 sm:p-5" aria-label="Roblox applications">
          <div className="flex size-12 items-center justify-center rounded-xl bg-secondary text-neon">
            <Gamepad2 className="size-6" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-sm font-semibold">ROBLOX Player &amp; Studio</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Official Roblox information and operating-system launch paths.
            </p>
          </div>
          <Button asChild size="sm" variant="outline"><Link to="/roblox-player">Roblox Player</Link></Button>
          <Button asChild size="sm"><Link to="/roblox-studio">Roblox Studio</Link></Button>
        </section>

        <section aria-labelledby="my-apps">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AppWindow className="size-4 text-neon" />
              <h2 id="my-apps" className="font-display text-sm font-semibold">My Apps shortcuts</h2>
            </div>
            <span className="text-[10px] text-muted-foreground">Saved on this device</span>
          </div>
          {pinned.length ? (
            <div className="flex gap-3 overflow-x-auto pb-2">
              {pinned.map((app) => (
                <div key={app.id} className="glass-panel flex min-w-52 items-center gap-3 rounded-xl p-3">
                  {app.icon
                    ? <img src={app.icon} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-10 rounded-lg" />
                    : <AppWindow className="size-8 text-violet" />}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold">{app.name}</p>
                    <a href={app.storeUrl} target="_blank" rel="noopener noreferrer" className="text-[10px] text-neon hover:underline">
                      Open store listing
                    </a>
                  </div>
                  <Button variant="ghost" size="icon-sm" aria-label={`Remove ${app.name} shortcut`} onClick={() => togglePin(app)}>
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-border p-4 text-xs text-muted-foreground">
              Pin listings to keep launch links in this device’s My Apps section. These are shortcuts,
              not claims that the native apps are installed.
            </p>
          )}
          {pinnedPlayIds.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {googlePlayApps.filter((app) => pinnedPlayIds.includes(app.id)).map((app) => (
                <div key={app.id} className="glass-panel inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs">
                  <a href={googlePlayListingUrl(app)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 hover:text-neon">
                    <Gamepad2 className="size-4 text-neon" /> {app.name} · Google Play
                  </a>
                  <button type="button" aria-label={`Remove ${app.name} shortcut`} onClick={() => togglePlayPin(app)}>
                    <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section aria-labelledby="app-results">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="app-results" className="font-display text-sm font-semibold">
                {query.data?.results.length ? `App Store results for “${term}”` : "Discover apps"}
              </h2>
              <p className="mt-1 text-[10px] text-muted-foreground">
                Apple’s US catalogue. Ratings and screenshots are supplied by Apple and may be missing.
              </p>
            </div>
            <label className="flex items-center gap-2 text-[10px] text-muted-foreground">
              Sort
              <select
                value={sort}
                onChange={(event) => setSort(event.target.value as typeof sort)}
                className="rounded-md border border-input bg-background px-2 py-1.5 text-foreground"
              >
                <option value="match">Best match</option>
                <option value="rating">Top rated</option>
                <option value="recent">Recently released</option>
              </select>
            </label>
          </div>
          {query.isLoading ? (
            <div className="glass-panel flex min-h-48 items-center justify-center gap-2 rounded-2xl text-sm text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin text-neon" /> Searching the app catalogue…
            </div>
          ) : query.error ? (
            <div role="alert" className="glass-panel flex flex-col items-center gap-3 rounded-2xl p-8 text-center">
              <p className="text-sm text-muted-foreground">{query.error.message}</p>
              <Button variant="outline" onClick={() => void query.refetch()}>Retry</Button>
            </div>
          ) : listings.length ? (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {listings.map((app) => (
                <article key={app.id} className="glass-panel min-w-0 rounded-2xl p-4">
                  <div className="flex items-start gap-3">
                    {app.icon
                      ? <img src={app.icon} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-14 rounded-xl bg-secondary object-cover" />
                      : <AppWindow className="size-10 text-violet" />}
                    <div className="min-w-0 flex-1">
                      <h3 className="line-clamp-2 font-semibold">{app.name}</h3>
                      <p className="mt-1 truncate text-[10px] text-muted-foreground">{app.developer || "Developer not listed"}</p>
                      <p className="mt-1 text-[10px] text-muted-foreground">
                        {app.genre || "Category unavailable"}
                        {app.rating !== null ? ` · ${app.rating.toFixed(1)}★` : ""}
                        {app.ratingCount ? ` · ${app.ratingCount.toLocaleString()} ratings` : ""}
                        {app.price !== null ? ` · ${app.price === 0 ? "Free" : `$${app.price.toFixed(2)}`}` : ""}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`${pinned.some((item) => item.id === app.id) ? "Remove" : "Pin"} ${app.name}`}
                      onClick={() => togglePin(app)}
                    >
                      <Pin className={pinned.some((item) => item.id === app.id) ? "size-4 fill-current text-neon" : "size-4"} />
                    </Button>
                  </div>
                  <p className="mt-3 line-clamp-3 text-xs leading-5 text-muted-foreground">
                    {app.description || "No description provided by the store listing."}
                  </p>
                  {app.screenshots.length > 0 && (
                    <div className="mt-3 flex gap-2 overflow-x-auto">
                      {app.screenshots.slice(0, 3).map((screenshot) => (
                        <img
                          key={screenshot}
                          src={screenshot}
                          alt={`${app.name} screenshot`}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="h-24 w-auto max-w-36 rounded-lg border border-border/70 object-cover"
                        />
                      ))}
                    </div>
                  )}
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button asChild size="sm">
                      <a href={app.storeUrl} target="_blank" rel="noopener noreferrer">
                        <Download className="size-3.5" /> App Store
                      </a>
                    </Button>
                    <Button asChild size="sm" variant="outline">
                      <a href={searchGooglePlayUrl(app.name)} target="_blank" rel="noopener noreferrer">
                        Find on Google Play
                      </a>
                    </Button>
                    <Button asChild size="sm" variant="outline">
                      <a href={microsoftStoreSearchUrl(app.name)} target="_blank" rel="noopener noreferrer">
                        Microsoft Store
                      </a>
                    </Button>
                    {app.developerUrl && (
                      <Button asChild size="sm" variant="ghost">
                        <a href={app.developerUrl} target="_blank" rel="noopener noreferrer">
                          Publisher <ExternalLink className="size-3.5" />
                        </a>
                      </Button>
                    )}
                  </div>
                  <p className="mt-2 text-[9px] text-muted-foreground">
                    Store availability and app identity differ by platform. NIGHTMARE can’t inspect native installation state.
                  </p>
                </article>
              ))}
            </div>
          ) : (
            <div className="glass-panel rounded-2xl p-10 text-center text-sm text-muted-foreground">
              No applications matched this search. Try another term.
            </div>
          )}
          {query.data && <p className="mt-4 text-center text-[10px] text-muted-foreground">{query.data.attribution}</p>}
        </section>
      </div>
    </div>
  );
}
