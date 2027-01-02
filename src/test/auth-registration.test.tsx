import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { rememberAccount } from "@/lib/remembered-accounts";

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  signUp: vi.fn(),
  signInWithOAuth: vi.fn(),
  lovableSignInWithOAuth: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => mocks.navigate,
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { signUp: mocks.signUp, signInWithOAuth: mocks.signInWithOAuth } },
}));

vi.mock("@/integrations/lovable", () => ({
  lovable: { auth: { signInWithOAuth: mocks.lovableSignInWithOAuth } },
}));

import { AuthScreen } from "@/components/auth-screen";

function openRegistration() {
  render(<AuthScreen />);
  fireEvent.click(screen.getByRole("button", { name: "Create an account" }));
  fireEvent.change(screen.getByLabelText("Username"), {
    target: { value: "nightmare_user" },
  });
  fireEvent.change(screen.getByLabelText("Email address"), {
    target: { value: "user@example.com" },
  });
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: "strong-password" },
  });
}

describe("email registration", () => {
  beforeEach(() => {
    mocks.navigate.mockReset();
    mocks.signUp.mockReset();
    mocks.signInWithOAuth.mockReset();
    mocks.lovableSignInWithOAuth.mockReset();
    mocks.signInWithOAuth.mockResolvedValue({ tokens: null, error: null, redirected: true });
    const storage = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
      clear: () => storage.clear(),
    });
  });

  afterEach(() => vi.unstubAllGlobals());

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

  it("creates the account with the username and opens the dashboard when Supabase returns a session", async () => {
    mocks.signUp.mockResolvedValue({
      data: { session: { access_token: "test-session" }, user: null },
      error: null,
    });
    openRegistration();

    fireEvent.click(screen.getByRole("button", { name: "Create Account" }));

    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith({ to: "/desktop" }));
    expect(mocks.signUp).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "user@example.com",
        options: expect.objectContaining({
          data: { display_name: "nightmare_user", username: "nightmare_user" },
        }),
      }),
    );
  });

  it("does not claim immediate registration when email confirmation prevents a session", async () => {
    mocks.signUp.mockResolvedValue({
      data: { session: null, user: { id: "pending-user" } },
      error: null,
    });
    openRegistration();

    fireEvent.click(screen.getByRole("button", { name: "Create Account" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Check your email to confirm your account",
    );
    expect(mocks.navigate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Back to email sign in" }));
    expect(screen.getByRole("heading", { name: "Welcome back" })).toBeInTheDocument();
    expect(screen.getByLabelText("Email address")).toHaveValue("user@example.com");
  });

  it("shows Supabase registration failures without navigating", async () => {
    mocks.signUp.mockResolvedValue({
      data: { session: null, user: null },
      error: new Error("Signup is unavailable"),
    });
    openRegistration();

    fireEvent.click(screen.getByRole("button", { name: "Create Account" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Signup is unavailable");
    expect(mocks.navigate).not.toHaveBeenCalled();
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
