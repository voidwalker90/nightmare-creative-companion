import {
  Bot,
  Code2,
  Film,
  FolderOpen,
  Gamepad2,
  Globe2,
  House,
  LayoutDashboard,
  Sparkles,
  Store,
  Tv,
  WandSparkles,
  SlidersHorizontal,
  type LucideIcon,
} from "lucide-react";

export type DesktopTheme = "dark" | "light";
export const desktopThemeKey = "nightmare.desktop.theme";
export const desktopThemeEvent = "nightmare:desktop-theme-change";

export function getDesktopTheme(): DesktopTheme {
  try {
    return window.localStorage.getItem(desktopThemeKey) === "light" ? "light" : "dark";
  } catch (error) {
    console.error("[NIGHTMARE Desktop] Could not read the saved theme.", error);
    return "dark";
  }
}

export function applyDesktopTheme(theme: DesktopTheme) {
  document.documentElement.classList.toggle("light", theme === "light");
  document.documentElement.classList.toggle("dark", theme === "dark");
  try {
    window.localStorage.setItem(desktopThemeKey, theme);
  } catch (error) {
    console.error("[NIGHTMARE Desktop] Could not save the selected theme.", error);
  }
  const event = () => new CustomEvent(desktopThemeEvent, { detail: theme });
  window.dispatchEvent(event());
  if (window.parent !== window) {
    window.parent.document.documentElement.classList.toggle("light", theme === "light");
    window.parent.document.documentElement.classList.toggle("dark", theme === "dark");
    window.parent.dispatchEvent(event());
  }
}

export type DesktopApp = {
  id: string;
  name: string;
  path: string;
  icon: LucideIcon;
  description: string;
  accent: string;
};

export const desktopApps: DesktopApp[] = [
  { id: "nightmare-ai", name: "NIGHTMARE AI", path: "/chat", icon: Bot, description: "Original AI assistant", accent: "text-neon" },
  { id: "nexus-ai", name: "NEXUS AI", path: "/nexus", icon: Sparkles, description: "Independent second assistant", accent: "text-violet" },
  { id: "game-center", name: "Game Center", path: "/games", icon: Gamepad2, description: "Playable games and scores", accent: "text-success" },
  { id: "game-creator", name: "AI Game Creator", path: "/studio", icon: WandSparkles, description: "Create and preview games", accent: "text-neon" },
  { id: "app-creator", name: "AI App Creator", path: "/app-creator", icon: Code2, description: "Generate and save web apps", accent: "text-violet" },
  { id: "browser", name: "Browser", path: "/browser", icon: Globe2, description: "Search and browse the web", accent: "text-violet" },
  { id: "anime-center", name: "Anime Center", path: "/anime", icon: Tv, description: "Anime metadata and official links", accent: "text-violet" },
  { id: "movie-center", name: "Movie Center", path: "/movies", icon: Film, description: "Movie metadata and legal providers", accent: "text-neon" },
  { id: "app-store", name: "App Store", path: "/app-store", icon: Store, description: "Discover apps and open official stores", accent: "text-success" },
  { id: "roblox-player", name: "ROBLOX Player", path: "/roblox-player", icon: Gamepad2, description: "Official Roblox Player links", accent: "text-warning" },
  { id: "roblox-studio", name: "ROBLOX Studio", path: "/roblox-studio", icon: Code2, description: "Official Creator Hub and setup", accent: "text-neon" },
  { id: "file-manager", name: "File Manager", path: "/files", icon: FolderOpen, description: "Manage your private documents", accent: "text-warning" },
  { id: "settings", name: "Settings", path: "/settings", icon: SlidersHorizontal, description: "Appearance and account settings", accent: "text-violet" },
  { id: "home", name: "Workspace", path: "/home", icon: House, description: "Your NIGHTMARE dashboard", accent: "text-success" },
  { id: "admin", name: "Admin Panel", path: "/admin", icon: LayoutDashboard, description: "Platform administration", accent: "text-warning" },
];

export function clampWindowPosition(
  x: number,
  y: number,
  width: number,
  height: number,
  viewportWidth: number,
  viewportHeight: number,
) {
  return {
    x: Math.max(0, Math.min(x, Math.max(0, viewportWidth - width))),
    y: Math.max(0, Math.min(y, Math.max(0, viewportHeight - height))),
  };
}
