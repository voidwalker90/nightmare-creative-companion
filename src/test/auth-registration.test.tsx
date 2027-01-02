import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { rememberAccount } from "@/lib/remembered-accounts";

const mocks = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  signInWithOAuth: vi.fn(),
  lovableSignInWithOAuth: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      signInWithPassword: mocks.signInWithPassword,
      resetPasswordForEmail: mocks.resetPasswordForEmail,
      signInWithOAuth: mocks.signInWithOAuth,
    },
  },
}));

vi.mock("@/integrations/lovable", () => ({
  lovable: { auth: { signInWithOAuth: mocks.lovableSignInWithOAuth } },
}));

import { AuthScreen } from "@/components/auth-screen";

describe("authentication screen", () => {
  beforeEach(() => {
    mocks.signInWithPassword.mockReset();
    mocks.resetPasswordForEmail.mockReset();
    mocks.signInWithOAuth.mockReset();
    mocks.lovableSignInWithOAuth.mockReset();
    mocks.signInWithOAuth.mockResolvedValue({ tokens: null, error: null, redirected: true });
    mocks.signInWithPassword.mockResolvedValue({ error: null });
    mocks.resetPasswordForEmail.mockResolvedValue({ error: null });
    const storage = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
      clear: () => storage.clear(),
    });
  });

  afterEach(() => {
    window.history.replaceState(window.history.state, "", "/");
    vi.unstubAllGlobals();
  });

  it.each(["google", "github"] as const)(
    "uses Supabase OAuth and returns %s sign in to the desktop route",
    async (provider) => {
      render(<AuthScreen />);

      fireEvent.click(
        screen.getByRole("button", {
          name: provider === "google" ? "Continue with Google" : "Continue with GitHub",
        }),
      );

      await waitFor(() =>
        expect(mocks.signInWithOAuth).toHaveBeenCalledWith({
          provider,
          options: { redirectTo: `${window.location.origin}/desktop` },
        }),
      );
    },
  );

  it("returns Lovable sign-in to the desktop route", async () => {
    mocks.lovableSignInWithOAuth.mockResolvedValue({
      tokens: null,
      error: null,
      redirected: true,
    });
    render(<AuthScreen />);

    fireEvent.click(screen.getByRole("button", { name: "Continue with Lovable" }));

    await waitFor(() =>
      expect(mocks.lovableSignInWithOAuth).toHaveBeenCalledWith("lovable", {
        redirect_uri: `${window.location.origin}/desktop`,
      }),
    );
  });

  it("starts Lovable sign-in automatically in the standalone tab", async () => {
    window.history.replaceState(window.history.state, "", "/desktop?startLovableOAuth=1");
    render(<AuthScreen />);

    await waitFor(() =>
      expect(mocks.lovableSignInWithOAuth).toHaveBeenCalledWith("lovable", {
        redirect_uri: `${window.location.origin}/desktop`,
      }),
    );
    expect(window.location.search).toBe("");
  });

  it("opens Lovable sign-in in a standalone tab from an embedded preview", () => {
    const originalTop = Object.getOwnPropertyDescriptor(window, "top");
    Object.defineProperty(window, "top", { configurable: true, value: {} });

    try {
      render(<AuthScreen />);

      expect(screen.getByRole("link", { name: "Continue with Lovable" })).toHaveAttribute(
        "href",
        `${window.location.origin}/desktop?startLovableOAuth=1`,
      );
      expect(screen.getByRole("link", { name: "Continue with Lovable" })).toHaveAttribute(
        "target",
        "_blank",
      );
    } finally {
      if (originalTop) Object.defineProperty(window, "top", originalTop);
    }
  });

  it("does not offer public sign-up", () => {
    render(<AuthScreen />);

    expect(screen.queryByRole("button", { name: /create an account/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /create account/i })).not.toBeInTheDocument();
  });

  it("signs in an existing email account", async () => {
    render(<AuthScreen />);
    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "user@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "strong-password" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enter NIGHTMARE" }));

    await waitFor(() =>
      expect(mocks.signInWithPassword).toHaveBeenCalledWith({
        email: "user@example.com",
        password: "strong-password",
      }),
    );
  });

  it("sends password recovery to the reset route", async () => {
    render(<AuthScreen />);
    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "user@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Forgot password?" }));
    fireEvent.click(screen.getByRole("button", { name: "Send recovery link" }));

    await waitFor(() =>
      expect(mocks.resetPasswordForEmail).toHaveBeenCalledWith("user@example.com", {
        redirectTo: `${window.location.origin}/reset-password`,
      }),
    );
    expect(await screen.findByRole("status")).toHaveTextContent("Recovery link sent");
  });

  it("remembers multiple accounts locally and greets the selected account", async () => {
    rememberAccount("first@example.com", "First User");
    rememberAccount("second@example.com", "Second User");
    render(<AuthScreen />);

    expect(
      await screen.findByRole("heading", { name: "Welcome back, Second User" }),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Accounts saved on this device"), {
      target: { value: "first@example.com" },
    });
    expect(screen.getByRole("heading", { name: "Welcome back, First User" })).toBeInTheDocument();

    const saved = JSON.parse(localStorage.getItem("nightmare-remembered-accounts") ?? "[]");
    expect(saved).toEqual([
      { email: "second@example.com", displayName: "Second User" },
      { email: "first@example.com", displayName: "First User" },
    ]);
  });
});
