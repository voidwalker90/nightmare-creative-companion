import { createFileRoute } from "@tanstack/react-router";
import { Check, Moon, Palette, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import {
  applyAppearancePreferences,
  appearanceEvent,
  defaultAppearance,
  getAppearancePreferences,
  saveAppearancePreferences,
  type AppearancePreferences,
} from "@/lib/appearance";
import {
  applyDesktopTheme,
  desktopThemeEvent,
  getDesktopTheme,
  type DesktopTheme,
} from "@/lib/desktop";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({ meta: [{ title: "Settings — NIGHTMARE ∞" }] }),
  component: SettingsPage,
});

function SettingsPage() {
  const { profile, user, signOut } = useAuth();
  const [theme, setTheme] = useState<DesktopTheme>("dark");
  const [appearance, setAppearance] = useState<AppearancePreferences>(defaultAppearance);

  useEffect(() => {
    setTheme(getDesktopTheme());
    const savedAppearance = getAppearancePreferences();
    setAppearance(savedAppearance);
    applyAppearancePreferences(savedAppearance);
    const onThemeChange = (event: Event) => setTheme((event as CustomEvent<DesktopTheme>).detail);
    const onAppearanceChange = (event: Event) =>
      setAppearance((event as CustomEvent<AppearancePreferences>).detail);
    window.addEventListener(desktopThemeEvent, onThemeChange);
    window.addEventListener(appearanceEvent, onAppearanceChange);
    return () => {
      window.removeEventListener(desktopThemeEvent, onThemeChange);
      window.removeEventListener(appearanceEvent, onAppearanceChange);
    };
  }, []);

  function updateAppearance<K extends keyof AppearancePreferences>(
    key: K,
    value: AppearancePreferences[K],
  ) {
    const next = { ...appearance, [key]: value };
    try {
      saveAppearancePreferences(next);
      setAppearance(next);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Appearance could not be saved.");
    }
  }

  return (
    <div className="neon-scrollbar flex-1 overflow-y-auto p-5 sm:p-8">
      <div className="mx-auto max-w-3xl space-y-6">
        <header>
          <p className="text-[10px] uppercase tracking-[0.22em] text-neon">System preferences</p>
          <h1 className="mt-1 font-display text-2xl font-bold">Settings</h1>
        </header>

        <section className="glass-panel rounded-2xl p-5 sm:p-6">
          <h2 className="font-display text-base font-semibold">Appearance</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Choose a theme for NIGHTMARE on this device.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button
              variant={theme === "dark" ? "default" : "outline"}
              aria-pressed={theme === "dark"}
              onClick={() => applyDesktopTheme("dark")}
            >
              <Moon className="size-4" /> Dark
            </Button>
            <Button
              variant={theme === "light" ? "default" : "outline"}
              aria-pressed={theme === "light"}
              onClick={() => applyDesktopTheme("light")}
            >
              <Sun className="size-4" /> Light
            </Button>
          </div>
        </section>

        <section className="glass-panel rounded-2xl p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <Palette className="size-4 text-neon" />
            <h2 className="font-display text-base font-semibold">Customization studio</h2>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Customize NIGHTMARE&apos;s accent, desktop wallpaper, dashboard spacing, and sidebar.
            Preferences are saved on this device.
          </p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <PreferenceSelect
              label="Accent color"
              value={appearance.accent}
              onChange={(value) => updateAppearance("accent", value)}
              options={
                [
                  ["default", "NIGHTMARE original"],
                  ["violet", "Neon violet"],
                  ["cyan", "Cyber cyan"],
                  ["gold", "Signal gold"],
                ] as const
              }
            />
            <PreferenceSelect
              label="Desktop wallpaper"
              value={appearance.wallpaper}
              onChange={(value) => updateAppearance("wallpaper", value)}
              options={
                [
                  ["nebula", "Neural nebula"],
                  ["aurora", "Violet aurora"],
                  ["horizon", "Cyber horizon"],
                ] as const
              }
            />
            <PreferenceSelect
              label="Dashboard layout"
              value={appearance.layout}
              onChange={(value) => updateAppearance("layout", value)}
              options={
                [
                  ["spacious", "Spacious"],
                  ["compact", "Compact"],
                ] as const
              }
            />
            <PreferenceSelect
              label="Sidebar appearance"
              value={appearance.sidebar}
              onChange={(value) => updateAppearance("sidebar", value)}
              options={
                [
                  ["glass", "Glass"],
                  ["solid", "Solid"],
                ] as const
              }
            />
            <PreferenceSelect
              label="Sidebar density"
              value={appearance.sidebarDensity}
              onChange={(value) => updateAppearance("sidebarDensity", value)}
              options={
                [
                  ["comfortable", "Comfortable"],
                  ["compact", "Compact"],
                ] as const
              }
            />
          </div>
          <p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground" role="status">
            <Check className="size-3.5 text-success" />
            Current: {appearance.accent}, {appearance.wallpaper}, {appearance.layout} layout,{" "}
            {appearance.sidebar} sidebar, {appearance.sidebarDensity} spacing
          </p>
        </section>

        <section className="glass-panel rounded-2xl p-5 sm:p-6">
          <h2 className="font-display text-base font-semibold">Account</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Signed in as {profile?.display_name || "Operator"}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">{user?.email}</p>
          <Button variant="outline" className="mt-4" onClick={() => void signOut()}>
            Sign out
          </Button>
        </section>
      </div>
    </div>
  );
}

function PreferenceSelect<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
}) {
  return (
    <label className="grid gap-2 text-xs text-muted-foreground">
      {label}
      <select
        value={value}
        onChange={(event) => {
          const option = options.find(([optionValue]) => optionValue === event.target.value);
          if (option) onChange(option[0]);
        }}
        className="appearance-control h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground"
      >
        {options.map(([optionValue, optionLabel]) => (
          <option key={optionValue} value={optionValue}>
            {optionLabel}
          </option>
        ))}
      </select>
    </label>
  );
}
