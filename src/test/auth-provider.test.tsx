import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  signInAnonymously: vi.fn(),
  onAuthStateChange: vi.fn(),
  signOut: vi.fn(),
  from: vi.fn(),
  showError: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: mocks.getSession,
      signInAnonymously: mocks.signInAnonymously,
      onAuthStateChange: mocks.onAuthStateChange,
      signOut: mocks.signOut,
    },
    from: mocks.from,
  },
}));

vi.mock("sonner", () => ({
  toast: { error: mocks.showError },
}));

import { AuthProvider, useAuth } from "@/components/auth-provider";

const guestSession = {
  access_token: "guest-access-token",
  refresh_token: "guest-refresh-token",
  token_type: "bearer",
  expires_in: 3600,
  user: {
    id: "guest-user",
    aud: "authenticated",
    created_at: "2027-01-01T00:00:00.000Z",
    app_metadata: { provider: "anonymous", providers: ["anonymous"] },
    user_metadata: { display_name: "Guest", username: "guest" },
    is_anonymous: true,
  },
};

function AuthState() {
  const { user, loading, signOut } = useAuth();
  return (
    <div>
      <span>
        {loading ? "loading" : user?.is_anonymous ? "guest" : user ? "member" : "signed-out"}
      </span>
      <button onClick={() => void signOut()}>Sign out</button>
    </div>
  );
}

describe("automatic guest accounts", () => {
  let authListener: ((event: string, session: typeof guestSession | null) => void) | undefined;

  beforeEach(() => {
    vi.clearAllMocks();
    const storage = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
      clear: () => storage.clear(),
    });
    localStorage.removeItem("nightmare-explicit-sign-out");
    mocks.getSession.mockResolvedValue({ data: { session: null }, error: null });
    mocks.from.mockImplementation((table: string) => ({
      select: () => ({
        eq: () =>
          table === "profiles"
            ? { maybeSingle: async () => ({ data: null, error: null }) }
            : Promise.resolve({ data: [], error: null }),
      }),
    }));
    mocks.onAuthStateChange.mockImplementation((callback) => {
      authListener = callback;
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    });
    mocks.signInAnonymously.mockImplementation(async () => {
      authListener?.("SIGNED_IN", guestSession);
      return { data: { session: guestSession, user: guestSession.user }, error: null };
    });
    mocks.signOut.mockResolvedValue({ error: null });
  });

  afterEach(() => {
    localStorage.removeItem("nightmare-explicit-sign-out");
    vi.unstubAllGlobals();
  });

  it("creates a persistent guest account when the device has no session", async () => {
    render(
      <AuthProvider>
        <AuthState />
      </AuthProvider>,
    );

    expect(await screen.findByText("guest")).toBeInTheDocument();
    expect(mocks.signInAnonymously).toHaveBeenCalledWith({
      options: { data: { display_name: "Guest", username: "guest" } },
    });
  });

  it("keeps an explicitly signed-out user on the sign-in screen instead of recreating a guest", async () => {
    localStorage.setItem("nightmare-explicit-sign-out", "true");
    render(
      <AuthProvider>
        <AuthState />
      </AuthProvider>,
    );

    expect(await screen.findByText("signed-out")).toBeInTheDocument();
    expect(mocks.signInAnonymously).not.toHaveBeenCalled();
  });

  it("allows a guest to switch accounts without silently creating another guest", async () => {
    mocks.getSession.mockResolvedValue({
      data: { session: guestSession },
      error: null,
    });
    render(
      <AuthProvider>
        <AuthState />
      </AuthProvider>,
    );
    expect(await screen.findByText("guest")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));

    await waitFor(() => expect(mocks.signOut).toHaveBeenCalled());
    expect(localStorage.getItem("nightmare-explicit-sign-out")).toBe("true");
    expect(mocks.signInAnonymously).not.toHaveBeenCalled();
  });
});
