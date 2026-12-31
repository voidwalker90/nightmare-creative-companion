import { createFileRoute } from "@tanstack/react-router";
import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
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

  useEffect(() => {
    setTheme(getDesktopTheme());
    const onThemeChange = (event: Event) =>
      setTheme((event as CustomEvent<DesktopTheme>).detail);
    window.addEventListener(desktopThemeEvent, onThemeChange);
    return () => window.removeEventListener(desktopThemeEvent, onThemeChange);
  }, []);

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
