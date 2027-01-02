import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  updateUser: vi.fn(),
  updateProfile: vi.fn(),
  profileEq: vi.fn(),
  refreshProfile: vi.fn(),
  signOut: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
  user: {
    id: "device-guest",
    email: null,
    is_anonymous: true,
    user_metadata: { username: "guest", display_name: "Guest" },
  },
}));

vi.mock("@/components/auth-provider", () => ({
  useAuth: () => ({
    user: mocks.user,
    profile: null,
    signOut: mocks.signOut,
    refreshProfile: mocks.refreshProfile,
  }),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { updateUser: mocks.updateUser },
    from: () => ({ update: mocks.updateProfile }),
  },
}));

vi.mock("sonner", () => ({
  toast: { success: mocks.success, error: mocks.error },
}));

import { Route } from "@/routes/_authenticated/settings";

const SettingsPage = Route.options.component;

describe("guest account settings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const storage = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
      clear: () => storage.clear(),
    });
    mocks.updateProfile.mockReturnValue({ eq: mocks.profileEq });
    mocks.profileEq.mockResolvedValue({ error: null });
    mocks.updateUser.mockResolvedValue({ data: { user: { email: null } }, error: null });
    mocks.refreshProfile.mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("links a guest account to email/password and saves editable profile names", async () => {
    if (!SettingsPage) throw new Error("Settings route has no page component.");
    render(<SettingsPage />);
    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "new_operator" } });
    fireEvent.change(screen.getByLabelText("Display name"), { target: { value: "New Operator" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "user@example.com" } });
    fireEvent.change(screen.getByLabelText("Create password"), {
      target: { value: "strong-password" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Secure guest account" }));

    await waitFor(() =>
      expect(mocks.updateUser).toHaveBeenCalledWith({
        email: "user@example.com",
        password: "strong-password",
        data: { username: "new_operator", display_name: "New Operator" },
      }),
    );
    expect(mocks.updateProfile).toHaveBeenCalledWith({ display_name: "New Operator" });
    expect(mocks.profileEq).toHaveBeenCalledWith("id", "device-guest");
    expect(mocks.refreshProfile).toHaveBeenCalled();
    expect(mocks.success).toHaveBeenCalledWith(
      "Check user@example.com to confirm the email and finish securing your account.",
    );
  });

  it("keeps an existing guest local until it is secured or switched", () => {
    if (!SettingsPage) throw new Error("Settings route has no page component.");
    render(<SettingsPage />);

    expect(
      screen
        .getAllByRole("status")
        .some((status) => status.textContent?.includes("guest account is saved on this device")),
    ).toBe(true);
    expect(
      screen.getByRole("button", { name: "Switch to an existing account" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sign out" })).not.toBeInTheDocument();
  });
});
