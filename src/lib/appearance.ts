export type AccentColor = "default" | "violet" | "cyan" | "gold";
export type DesktopWallpaper = "nebula" | "aurora" | "horizon";
export type SidebarStyle = "glass" | "solid";
export type SidebarDensity = "comfortable" | "compact";
export type DashboardLayout = "spacious" | "compact";

export type AppearancePreferences = {
  accent: AccentColor;
  wallpaper: DesktopWallpaper;
  sidebar: SidebarStyle;
  sidebarDensity: SidebarDensity;
  layout: DashboardLayout;
};

export const appearanceStorageKey = "nightmare.appearance.v1";
export const appearanceEvent = "nightmare:appearance-change";

export const defaultAppearance: AppearancePreferences = {
  accent: "default",
  wallpaper: "nebula",
  sidebar: "glass",
  sidebarDensity: "comfortable",
  layout: "spacious",
};

const accents: AccentColor[] = ["default", "violet", "cyan", "gold"];
const wallpapers: DesktopWallpaper[] = ["nebula", "aurora", "horizon"];
const sidebarStyles: SidebarStyle[] = ["glass", "solid"];
const sidebarDensities: SidebarDensity[] = ["comfortable", "compact"];
const layouts: DashboardLayout[] = ["spacious", "compact"];

function normalizeAppearancePreferences(value: unknown): AppearancePreferences {
  if (!value || typeof value !== "object") return defaultAppearance;
  const preferences = value as Record<string, unknown>;
  return {
    accent: accents.includes(preferences["accent"] as AccentColor)
      ? (preferences["accent"] as AccentColor)
      : defaultAppearance.accent,
    wallpaper: wallpapers.includes(preferences["wallpaper"] as DesktopWallpaper)
      ? (preferences["wallpaper"] as DesktopWallpaper)
      : defaultAppearance.wallpaper,
    sidebar: sidebarStyles.includes(preferences["sidebar"] as SidebarStyle)
      ? (preferences["sidebar"] as SidebarStyle)
      : defaultAppearance.sidebar,
    sidebarDensity: sidebarDensities.includes(preferences["sidebarDensity"] as SidebarDensity)
      ? (preferences["sidebarDensity"] as SidebarDensity)
      : defaultAppearance.sidebarDensity,
    layout: layouts.includes(preferences["layout"] as DashboardLayout)
      ? (preferences["layout"] as DashboardLayout)
      : defaultAppearance.layout,
  };
}

export function readAppearancePreferences(storage: Pick<Storage, "getItem">) {
  const saved = storage.getItem(appearanceStorageKey);
  if (!saved) return defaultAppearance;
  try {
    const parsed: unknown = JSON.parse(saved);
    return normalizeAppearancePreferences(parsed);
  } catch {
    return defaultAppearance;
  }
}

export function getAppearancePreferences() {
  try {
    return readAppearancePreferences(window.localStorage);
  } catch (error) {
    console.error("[NIGHTMARE Appearance] Could not read saved preferences.", error);
    return defaultAppearance;
  }
}

export function applyAppearancePreferences(
  preferences: AppearancePreferences,
  root: HTMLElement = document.documentElement,
) {
  if (preferences.accent === "default") delete root.dataset["accent"];
  else root.dataset["accent"] = preferences.accent;
  root.dataset["wallpaper"] = preferences.wallpaper;
  root.dataset["sidebarStyle"] = preferences.sidebar;
  root.dataset["sidebarDensity"] = preferences.sidebarDensity;
  root.dataset["dashboardLayout"] = preferences.layout;
  window.dispatchEvent(new CustomEvent(appearanceEvent, { detail: preferences }));
}

export function saveAppearancePreferences(preferences: AppearancePreferences) {
  window.localStorage.setItem(appearanceStorageKey, JSON.stringify(preferences));
  applyAppearancePreferences(preferences);
}
