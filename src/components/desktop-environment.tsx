import { useEffect, useMemo, useRef, useState, type ComponentType, type MouseEvent } from "react";
import { Link } from "@tanstack/react-router";
import {
  Battery,
  BatteryCharging,
  BatteryFull,
  BatteryLow,
  Bell,
  ChevronUp,
  Grip,
  KeyRound,
  Minus,
  Power,
  Search,
  Settings2,
  Square,
  X,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  applyDesktopTheme,
  clampWindowPosition,
  desktopApps,
  desktopThemeEvent,
  getDesktopTheme,
  type DesktopApp,
  type DesktopTheme,
} from "@/lib/desktop";
import {
  batteryIconVariant,
  batteryPercentage,
  formatDeviceDate,
  formatDeviceTime,
  prefers24HourClock,
} from "@/lib/device-status";
import { Route as AppCreatorRoute } from "@/routes/_authenticated/app-creator";
import { Route as AppStoreRoute } from "@/routes/_authenticated/app-store";
import { Route as AdminRoute } from "@/routes/_authenticated/admin";
import { Route as AnimeRoute } from "@/routes/_authenticated/anime";
import { BrowserWorkspace } from "@/routes/_authenticated/browser";
import { ChatWorkspace } from "@/routes/_authenticated/chat";
import { Route as FilesRoute } from "@/routes/_authenticated/files";
import { Route as GamesRoute } from "@/routes/_authenticated/games";
import { Route as HomeRoute } from "@/routes/_authenticated/home";
import { Route as MoviesRoute } from "@/routes/_authenticated/movies";
import { Route as RobloxPlayerRoute } from "@/routes/_authenticated/roblox-player";
import { Route as RobloxStudioRoute } from "@/routes/_authenticated/roblox-studio";
import { Route as SettingsRoute } from "@/routes/_authenticated/settings";
import { Route as StudioRoute } from "@/routes/_authenticated/studio";

type WindowState = {
  id: string;
  app: DesktopApp;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  search: string;
  minimized: boolean;
  maximized: boolean;
};

type PointerAction = {
  id: string;
  kind: "move" | "resize";
  pointerX: number;
  pointerY: number;
  x: number;
  y: number;
  width: number;
  height: number;
};

type BatteryManagerLike = EventTarget & { charging: boolean; level: number };
type NavigatorWithBattery = Navigator & {
  getBattery?: () => Promise<BatteryManagerLike>;
};

const desktopAppComponents: Record<string, ComponentType | undefined> = {
  "game-center": GamesRoute.options.component,
  "game-creator": StudioRoute.options.component,
  "app-creator": AppCreatorRoute.options.component,
  "anime-center": AnimeRoute.options.component,
  "movie-center": MoviesRoute.options.component,
  "app-store": AppStoreRoute.options.component,
  "roblox-player": RobloxPlayerRoute.options.component,
  "roblox-studio": RobloxStudioRoute.options.component,
  "file-manager": FilesRoute.options.component,
  settings: SettingsRoute.options.component,
  home: HomeRoute.options.component,
  admin: AdminRoute.options.component,
};

export function DesktopEnvironment() {
  const { profile, isAdmin, signOut, user } = useAuth();
  const [windows, setWindows] = useState<WindowState[]>([]);
  const [activeWindowId, setActiveWindowId] = useState<string | null>(null);
  const [startOpen, setStartOpen] = useState(false);
  const [quickSettingsOpen, setQuickSettingsOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [appSearch, setAppSearch] = useState("");
  const [now, setNow] = useState(() => new Date());
  const [use24Hour, setUse24Hour] = useState(() => prefers24HourClock());
  const [battery, setBattery] = useState<{ percentage: number; charging: boolean } | null>(null);
  const [batteryUnavailable, setBatteryUnavailable] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [lightTheme, setLightTheme] = useState(false);
  const pointerAction = useRef<PointerAction | null>(null);
  const zIndex = useRef(5);
  const apps = useMemo(() => desktopApps.filter((app) => app.id !== "admin" || isAdmin), [isAdmin]);
  const filteredApps = apps.filter((app) =>
    app.name.toLowerCase().includes(appSearch.trim().toLowerCase()),
  );

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1_000);
    const media = window.matchMedia("(max-width: 767px)");
    const updateViewport = () => setIsMobile(media.matches);
    updateViewport();
    media.addEventListener("change", updateViewport);
    const savedTheme = getDesktopTheme() === "light";
    setLightTheme(savedTheme);
    applyDesktopTheme(savedTheme ? "light" : "dark");
    const onThemeChange = (event: Event) => {
      const nextTheme = (event as CustomEvent<DesktopTheme>).detail;
      setLightTheme(nextTheme === "light");
    };
    window.addEventListener(desktopThemeEvent, onThemeChange);
    return () => {
      window.clearInterval(timer);
      media.removeEventListener("change", updateViewport);
      window.removeEventListener(desktopThemeEvent, onThemeChange);
    };
  }, []);

  useEffect(() => {
    let active = true;
    let batteryManager: BatteryManagerLike | null = null;
    const updateBattery = () => {
      if (!batteryManager) return;
      const percentage = batteryPercentage(batteryManager.level);
      if (percentage === null) {
        setBattery(null);
        setBatteryUnavailable(true);
        return;
      }
      setBattery({ percentage, charging: batteryManager.charging });
      setBatteryUnavailable(false);
    };

    const initializeBattery = async () => {
      const getBattery = (navigator as NavigatorWithBattery).getBattery;
      if (!getBattery) {
        setBatteryUnavailable(true);
        return;
      }
      try {
        batteryManager = await getBattery.call(navigator);
        if (!active) return;
        updateBattery();
        batteryManager.addEventListener("levelchange", updateBattery);
        batteryManager.addEventListener("chargingchange", updateBattery);
      } catch {
        if (active) {
          setBattery(null);
          setBatteryUnavailable(true);
        }
      }
    };
    void initializeBattery();
    return () => {
      active = false;
      batteryManager?.removeEventListener("levelchange", updateBattery);
      batteryManager?.removeEventListener("chargingchange", updateBattery);
    };
  }, []);

  useEffect(() => {
    const onPointerMove = (event: PointerEvent) => {
      const action = pointerAction.current;
      if (!action) return;
      const dx = event.clientX - action.pointerX;
      const dy = event.clientY - action.pointerY;
      setWindows((current) =>
        current.map((item) => {
          if (item.id !== action.id || item.maximized) return item;
          if (action.kind === "resize") {
            return {
              ...item,
              width: Math.max(380, Math.min(action.width + dx, window.innerWidth)),
              height: Math.max(260, Math.min(action.height + dy, window.innerHeight - 60)),
            };
          }
          const next = clampWindowPosition(
            action.x + dx,
            action.y + dy,
            item.width,
            item.height,
            window.innerWidth,
            window.innerHeight - 56,
          );
          return { ...item, ...next };
        }),
      );
    };
    const onPointerUp = () => {
      pointerAction.current = null;
    };
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    };
  }, []);

  function openApp(app: DesktopApp, search?: string) {
    const existing = windows.find((item) => item.app.id === app.id);
    if (existing) {
      setWindows((current) =>
        current.map((item) =>
          item.id === existing.id
            ? {
                ...item,
                minimized: false,
                zIndex: ++zIndex.current,
                search: search ?? item.search,
              }
            : item,
        ),
      );
      setActiveWindowId(existing.id);
    } else {
      const offset = windows.length * 26;
      const id = crypto.randomUUID();
      setWindows((current) => [
        ...current,
        {
          id,
          app,
          x: Math.max(16, 72 + offset),
          y: Math.max(16, 44 + offset),
          width: Math.min(920, Math.max(380, window.innerWidth - 160)),
          height: Math.min(680, Math.max(320, window.innerHeight - 150)),
          zIndex: ++zIndex.current,
          search: search ?? "",
          minimized: false,
          maximized: false,
        },
      ]);
      setActiveWindowId(id);
    }
    setStartOpen(false);
    setAppSearch("");
  }

  function openLinkedApp(event: MouseEvent<HTMLDivElement>) {
    if (
      event.defaultPrevented ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    if (!(event.target instanceof Element)) return;
    const link = event.target.closest<HTMLAnchorElement>("a[href]");
    if (!link || (link.target && link.target !== "_self")) return;
    const destination = new URL(link.href, window.location.origin);
    if (destination.origin !== window.location.origin) return;
    const app = apps.find((candidate) => candidate.path === destination.pathname);
    if (!app) return;
    event.preventDefault();
    openApp(app, destination.search);
  }

  function focusWindow(id: string) {
    setActiveWindowId(id);
    setWindows((current) =>
      current.map((item) => (item.id === id ? { ...item, zIndex: ++zIndex.current } : item)),
    );
  }

  function beginPointerAction(
    event: React.PointerEvent,
    item: WindowState,
    kind: PointerAction["kind"],
  ) {
    if (isMobile || item.maximized || event.button !== 0) return;
    event.preventDefault();
    focusWindow(item.id);
    pointerAction.current = {
      id: item.id,
      kind,
      pointerX: event.clientX,
      pointerY: event.clientY,
      x: item.x,
      y: item.y,
      width: item.width,
      height: item.height,
    };
  }

  function toggleTheme() {
    const nextTheme = !lightTheme;
    setLightTheme(nextTheme);
    applyDesktopTheme(nextTheme ? "light" : "dark");
  }

  function closeWindow(id: string) {
    const remaining = windows.filter((item) => item.id !== id);
    setWindows(remaining);
    setActiveWindowId(
      remaining.filter((item) => !item.minimized).sort((a, b) => b.zIndex - a.zIndex)[0]?.id ??
        null,
    );
  }

  function minimizeWindow(id: string) {
    const remaining = windows.filter((item) => item.id !== id && !item.minimized);
    setWindows((current) =>
      current.map((item) => (item.id === id ? { ...item, minimized: true } : item)),
    );
    if (activeWindowId === id) {
      setActiveWindowId(remaining.sort((a, b) => b.zIndex - a.zIndex)[0]?.id ?? null);
    }
  }

  return (
    <main className="nightmare-desktop relative h-dvh min-h-0 overflow-hidden text-foreground">
      <div aria-hidden="true" className="desktop-wallpaper absolute inset-0" />
      <div aria-hidden="true" className="absolute inset-0 grid-bg opacity-25" />

      <header className="absolute inset-x-0 top-0 z-[60] flex h-10 items-center justify-between border-b border-white/10 bg-sidebar/90 px-3 text-[10px] shadow-[0_6px_24px_rgba(0,0,0,0.2)] backdrop-blur-xl sm:px-5 sm:text-xs">
        <div className="flex min-w-0 items-center gap-2 text-neon">
          <img src="/favicon.svg" alt="" className="size-5 shrink-0" />
          <span className="hidden font-display font-semibold tracking-wider sm:inline">
            NIGHTMARE
          </span>
          <span className="hidden text-muted-foreground sm:inline">SYSTEM STATUS</span>
        </div>
        <div className="flex min-w-0 items-center gap-2 sm:gap-4">
          <button
            type="button"
            onClick={() => setUse24Hour((value) => !value)}
            aria-label={`Switch to ${use24Hour ? "12" : "24"}-hour time`}
            title={`Switch to ${use24Hour ? "12" : "24"}-hour time`}
            className="font-mono tabular-nums text-foreground hover:text-neon focus-visible:outline-2 focus-visible:outline-primary"
          >
            {formatDeviceTime(now, use24Hour)}
          </button>
          <time
            dateTime={now.toISOString()}
            className="inline text-[9px] text-muted-foreground sm:text-xs"
            aria-label={`Local date: ${formatDeviceDate(now)}`}
          >
            {formatDeviceDate(now)}
          </time>
          <span className="flex items-center gap-1 text-muted-foreground" aria-live="polite">
            {batteryUnavailable || !battery ? (
              <>
                <Battery className="size-4" aria-hidden="true" />
                <span className="hidden sm:inline">Battery unavailable</span>
                <span className="sm:hidden" aria-label="Battery status unavailable">
                  N/A
                </span>
              </>
            ) : (
              <>
                {battery.charging ? (
                  <BatteryCharging className="size-4 text-success" aria-hidden="true" />
                ) : batteryIconVariant(battery.percentage) === "low" ? (
                  <BatteryLow className="size-4 text-warning" aria-hidden="true" />
                ) : batteryIconVariant(battery.percentage) === "full" ? (
                  <BatteryFull className="size-4 text-success" aria-hidden="true" />
                ) : (
                  <Battery className="size-4" aria-hidden="true" />
                )}
                <span className="font-mono tabular-nums">{battery.percentage}%</span>
                {battery.charging && (
                  <span className="hidden text-success sm:inline">Charging</span>
                )}
              </>
            )}
          </span>
        </div>
      </header>

      <section
        aria-label="Desktop applications"
        className="absolute inset-x-0 bottom-16 top-10 z-0 grid auto-rows-min grid-cols-2 content-start gap-2 overflow-y-auto p-3 sm:grid-cols-3 sm:p-5 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6"
      >
        {apps
          .filter((app) => app.id !== "admin")
          .map((app) => (
            <DesktopIcon key={app.id} app={app} onOpen={() => openApp(app)} />
          ))}
        {isAdmin && (
          <DesktopIcon
            app={desktopApps.find((app) => app.id === "admin")!}
            onOpen={() => openApp(desktopApps.find((app) => app.id === "admin")!)}
          />
        )}
      </section>

      {windows.map((item) => {
        const AppIcon = item.app.icon;
        const AppComponent = desktopAppComponents[item.app.id];
        const searchParams = new URLSearchParams(item.search);
        const conversationId = searchParams.get("id") ?? undefined;
        const query = searchParams.get("q") ?? undefined;
        return (
          <section
            key={item.id}
            aria-label={`${item.app.name} application window`}
            onPointerDown={() => focusWindow(item.id)}
            className={cn(
              "glass-panel fixed z-20 flex min-h-0 flex-col overflow-hidden rounded-xl border shadow-2xl shadow-black/50",
              activeWindowId === item.id ? "border-primary/55" : "border-border",
              item.minimized && "hidden",
              isMobile && "inset-x-1 bottom-[4.25rem] top-11",
            )}
            style={
              isMobile
                ? { zIndex: item.zIndex }
                : {
                    left: item.maximized ? 8 : item.x,
                    top: item.maximized ? 48 : item.y,
                    width: item.maximized ? "calc(100vw - 16px)" : item.width,
                    height: item.maximized ? "calc(100dvh - 112px)" : item.height,
                    zIndex: item.zIndex,
                  }
            }
          >
            <header
              className="flex h-11 shrink-0 touch-none items-center gap-2 border-b border-border/70 bg-sidebar/95 px-3"
              onPointerDown={(event) => beginPointerAction(event, item, "move")}
            >
              <AppIcon className={cn("size-4", item.app.accent)} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold">{item.app.name}</p>
                <p className="hidden truncate text-[9px] text-muted-foreground sm:block">
                  {item.app.description}
                </p>
              </div>
              <WindowButton label="Minimize window" onClick={() => minimizeWindow(item.id)}>
                <Minus className="size-3.5" />
              </WindowButton>
              {!isMobile && (
                <WindowButton
                  label={item.maximized ? "Restore window" : "Maximize window"}
                  onClick={() =>
                    setWindows((current) =>
                      current.map((entry) =>
                        entry.id === item.id ? { ...entry, maximized: !entry.maximized } : entry,
                      ),
                    )
                  }
                >
                  <Square className="size-3" />
                </WindowButton>
              )}
              <WindowButton
                label="Close window"
                onClick={() => closeWindow(item.id)}
                className="hover:bg-destructive hover:text-white"
              >
                <X className="size-4" />
              </WindowButton>
            </header>
            <div
              key={item.search}
              onClickCapture={openLinkedApp}
              className="min-h-0 flex-1 overflow-auto bg-background"
            >
              {item.app.id === "nightmare-ai" ? (
                <ChatWorkspace assistant="nightmare" id={conversationId} query={query} />
              ) : item.app.id === "nexus-ai" ? (
                <ChatWorkspace assistant="nexus" id={conversationId} query={query} />
              ) : item.app.id === "browser" ? (
                <BrowserWorkspace initialQuery={query} />
              ) : AppComponent ? (
                <AppComponent />
              ) : (
                <p role="alert" className="p-6 text-sm text-destructive">
                  This application could not be opened.
                </p>
              )}
            </div>
            {!isMobile && !item.maximized && (
              <button
                aria-label={`Resize ${item.app.name} window`}
                onPointerDown={(event) => beginPointerAction(event, item, "resize")}
                className="absolute bottom-0 right-0 z-10 flex size-6 touch-none items-center justify-center text-muted-foreground hover:text-neon"
              >
                <Grip className="size-4 rotate-[-45deg]" />
              </button>
            )}
          </section>
        );
      })}

      {startOpen && (
        <section className="glass-panel absolute bottom-[4.5rem] left-3 z-50 w-[min(22rem,calc(100vw-1.5rem))] rounded-2xl p-4 shadow-2xl">
          <div className="mb-4 flex items-center gap-3">
            <UserAvatar
              name={
                profile?.display_name ||
                (typeof user?.user_metadata["display_name"] === "string"
                  ? user.user_metadata["display_name"]
                  : "Operator")
              }
              url={profile?.avatar_url}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">
                {profile?.display_name ||
                  (typeof user?.user_metadata["display_name"] === "string"
                    ? user.user_metadata["display_name"]
                    : "Operator")}
              </p>
              <p className="text-[10px] uppercase tracking-wider text-success">NIGHTMARE account</p>
            </div>
            {user?.is_anonymous ? (
              <Button asChild variant="ghost" size="icon-sm" aria-label="Secure guest account">
                <Link to="/settings">
                  <KeyRound className="size-4" />
                </Link>
              </Button>
            ) : (
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Sign out"
                onClick={() => void signOut()}
              >
                <Power className="size-4" />
              </Button>
            )}
          </div>
          <div className="mb-3 flex items-center gap-2 rounded-lg border border-input bg-background px-3">
            <Search className="size-4 text-muted-foreground" />
            <Input
              value={appSearch}
              onChange={(event) => setAppSearch(event.target.value)}
              placeholder="Search applications"
              aria-label="Search desktop applications"
              className="h-9 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
            />
          </div>
          <div className="grid max-h-[45dvh] grid-cols-2 gap-2 overflow-y-auto">
            {filteredApps.map((app) => (
              <button
                key={app.id}
                onClick={() => openApp(app)}
                className="flex min-w-0 items-center gap-2 rounded-lg p-2 text-left hover:bg-secondary/70"
              >
                <app.icon className={cn("size-4 shrink-0", app.accent)} />
                <span className="truncate text-xs">{app.name}</span>
              </button>
            ))}
            {!filteredApps.length && (
              <p className="col-span-2 py-5 text-center text-xs text-muted-foreground">
                No matching installed applications.
              </p>
            )}
          </div>
        </section>
      )}

      {quickSettingsOpen && (
        <section className="glass-panel absolute bottom-[4.5rem] right-3 z-50 w-[min(19rem,calc(100vw-1.5rem))] rounded-2xl p-4 shadow-2xl">
          <div className="mb-4 flex items-center gap-2">
            <Settings2 className="size-4 text-neon" />
            <h2 className="text-sm font-semibold">Quick settings</h2>
          </div>
          <button
            onClick={toggleTheme}
            className="flex w-full items-center justify-between rounded-lg bg-background/70 p-3 text-left text-xs hover:bg-secondary/60"
          >
            <span>Appearance</span>
            <span className="text-muted-foreground">{lightTheme ? "Light" : "Dark"}</span>
          </button>
          <p className="mt-3 text-[10px] leading-4 text-muted-foreground">
            Theme preference is saved on this device. Other settings remain available in their
            existing application screens.
          </p>
        </section>
      )}

      {notificationsOpen && (
        <section className="glass-panel absolute bottom-[4.5rem] right-3 z-50 w-[min(20rem,calc(100vw-1.5rem))] rounded-2xl p-4 shadow-2xl">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Notifications</h2>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Close notifications"
              onClick={() => setNotificationsOpen(false)}
            >
              <X className="size-4" />
            </Button>
          </div>
          <p className="py-5 text-center text-xs text-muted-foreground">No new notifications.</p>
        </section>
      )}

      <footer className="absolute inset-x-0 bottom-0 z-[60] flex h-16 items-center gap-2 border-t border-white/10 bg-sidebar/95 px-2 shadow-[0_-8px_30px_rgba(0,0,0,0.25)] backdrop-blur-xl sm:px-4">
        <Button
          aria-label="Open start menu"
          variant={startOpen ? "secondary" : "ghost"}
          size="icon"
          className="shrink-0 text-neon"
          onClick={() => {
            setStartOpen((value) => !value);
            setQuickSettingsOpen(false);
            setNotificationsOpen(false);
          }}
        >
          <ChevronUp className="size-5" />
        </Button>
        <button
          onClick={() => openApp(apps[0]!)}
          className="hidden min-w-0 items-center gap-2 rounded-lg px-2 py-2 text-left hover:bg-secondary/60 sm:flex"
        >
          <img src="/favicon.svg" alt="" className="size-7" />
          <span className="font-display text-xs font-semibold tracking-wider">NIGHTMARE</span>
        </button>
        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
          {windows.map((item) => (
            <button
              key={item.id}
              title={item.app.name}
              onClick={() => (item.minimized ? openApp(item.app) : focusWindow(item.id))}
              className={cn(
                "flex max-w-40 shrink-0 items-center gap-2 rounded-md px-2 py-2 text-xs",
                activeWindowId === item.id && !item.minimized
                  ? "bg-secondary text-foreground"
                  : "text-muted-foreground hover:bg-secondary/50",
              )}
            >
              <item.app.icon className="size-4 shrink-0" />
              <span className="hidden truncate sm:block">{item.app.name}</span>
            </button>
          ))}
        </div>
        <Button
          aria-label="Open notifications"
          variant="ghost"
          size="icon-sm"
          onClick={() => {
            setNotificationsOpen((value) => !value);
            setQuickSettingsOpen(false);
            setStartOpen(false);
          }}
        >
          <Bell className="size-4" />
        </Button>
        <Button
          aria-label="Open quick settings"
          variant="ghost"
          size="icon-sm"
          onClick={() => {
            setQuickSettingsOpen((value) => !value);
            setNotificationsOpen(false);
            setStartOpen(false);
          }}
        >
          <Settings2 className="size-4" />
        </Button>
      </footer>
    </main>
  );
}

function DesktopIcon({ app, onOpen }: { app: DesktopApp; onOpen: () => void }) {
  return (
    <button
      onClick={onOpen}
      className="group flex min-h-24 flex-col items-center justify-center gap-2 rounded-xl px-2 py-3 text-center hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-primary sm:min-h-28"
    >
      <span
        className={cn(
          "flex size-12 items-center justify-center rounded-2xl border border-white/15 bg-black/20 shadow-lg backdrop-blur-sm transition-transform group-hover:scale-105 sm:size-14",
          app.accent,
        )}
      >
        <app.icon className="size-6 sm:size-7" />
      </span>
      <span className="desktop-icon-label max-w-28 text-[10px] font-medium leading-4 drop-shadow sm:text-xs">
        {app.name}
      </span>
    </button>
  );
}

function WindowButton({
  children,
  label,
  onClick,
  className,
}: {
  children: React.ReactNode;
  label: string;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      className={cn(
        "flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground",
        className,
      )}
    >
      {children}
    </button>
  );
}

function UserAvatar({ name, url }: { name: string; url: string | null | undefined }) {
  return url ? (
    <img
      src={url}
      alt={`${name} avatar`}
      loading="lazy"
      className="size-9 rounded-full object-cover"
    />
  ) : (
    <div
      aria-hidden="true"
      className="flex size-9 items-center justify-center rounded-full bg-secondary text-neon"
    >
      {name.slice(0, 1).toUpperCase()}
    </div>
  );
}
