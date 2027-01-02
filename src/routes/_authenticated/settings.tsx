import { createFileRoute } from "@tanstack/react-router";
import { Check, Moon, Palette, Sun } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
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
  const { profile, user, signOut, refreshProfile } = useAuth();
  const [theme, setTheme] = useState<DesktopTheme>("dark");
  const [appearance, setAppearance] = useState<AppearancePreferences>(defaultAppearance);
  const [username, setUsername] = useState(
    typeof user?.user_metadata["username"] === "string" ? user.user_metadata["username"] : "",
  );
  const [displayName, setDisplayName] = useState(
    profile?.display_name ??
      (typeof user?.user_metadata["display_name"] === "string"
        ? user.user_metadata["display_name"]
        : ""),
  );
  const [email, setEmail] = useState(user?.email ?? "");
  const [password, setPassword] = useState("");
  const [savingAccount, setSavingAccount] = useState(false);
  const isGuest = user?.is_anonymous === true;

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

  async function saveAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;
    const normalizedUsername = username.trim();
    const normalizedDisplayName = displayName.trim();
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[A-Za-z0-9_]{3,24}$/.test(normalizedUsername)) {
      toast.error("Username must be 3–24 characters using letters, numbers, or underscores.");
      return;
    }
    if (!normalizedDisplayName) {
      toast.error("Display name cannot be empty.");
      return;
    }
    if (isGuest && (!normalizedEmail || !password)) {
      toast.error("Add an email and password to secure this guest account.");
      return;
    }
    if (password && password.length < 6) {
      toast.error("Password must be at least 6 characters.");
      return;
    }

    setSavingAccount(true);
    try {
      const updates: {
        email?: string;
        password?: string;
        data: { username: string; display_name: string };
      } = {
        data: { username: normalizedUsername, display_name: normalizedDisplayName },
      };
      if (normalizedEmail && normalizedEmail !== (user.email ?? "").toLowerCase()) {
        updates.email = normalizedEmail;
      }
      if (password) updates.password = password;

      const { data, error } = await supabase.auth.updateUser(updates);
      if (error) throw error;
      const { error: profileError } = await supabase
        .from("profiles")
        .update({ display_name: normalizedDisplayName })
        .eq("id", user.id);
      if (profileError) throw profileError;

      await refreshProfile();
      setPassword("");
      const emailNeedsConfirmation =
        Boolean(updates.email) && data.user.email?.toLowerCase() !== normalizedEmail;
      toast.success(
        emailNeedsConfirmation
          ? `Check ${normalizedEmail} to confirm the email and finish securing your account.`
          : "Account settings saved.",
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Account settings could not be saved.");
    } finally {
      setSavingAccount(false);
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
            Signed in as{" "}
            {profile?.display_name ||
              (typeof user?.user_metadata["display_name"] === "string"
                ? user.user_metadata["display_name"]
                : "Operator")}
          </p>
          {isGuest && (
            <p
              role="status"
              className="mt-2 rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm text-muted-foreground"
            >
              This guest account is saved on this device. Add an email and password to use it on
              other devices. If you already have an account, switch to it below.
            </p>
          )}
          <form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={saveAccount}>
            <div className="space-y-2">
              <Label htmlFor="account-username">Username</Label>
              <Input
                id="account-username"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                autoComplete="username"
                autoCapitalize="none"
                minLength={3}
                maxLength={24}
                pattern="[A-Za-z0-9_]{3,24}"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="account-display-name">Display name</Label>
              <Input
                id="account-display-name"
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                maxLength={80}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="account-email">Email</Label>
              <Input
                id="account-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                required={isGuest}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="account-password">
                {isGuest ? "Create password" : "Change password"}
              </Label>
              <Input
                id="account-password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="new-password"
                minLength={6}
                required={isGuest}
                placeholder={isGuest ? "At least 6 characters" : "Leave blank to keep current"}
              />
            </div>
            <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
              <Button type="submit" disabled={savingAccount}>
                {savingAccount ? "Saving…" : isGuest ? "Secure guest account" : "Save account"}
              </Button>
              {!isGuest && (
                <Button type="button" variant="outline" onClick={() => void signOut()}>
                  Sign out
                </Button>
              )}
              {isGuest && (
                <Button type="button" variant="outline" onClick={() => void signOut()}>
                  Switch to an existing account
                </Button>
              )}
            </div>
          </form>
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
