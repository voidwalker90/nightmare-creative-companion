import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ComponentType } from "react";
import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  routeOptions: { value: null as unknown },
  onAuthStateChange: vi.fn(),
  updateUser: vi.fn(),
}));

let authListener: ((event: AuthChangeEvent, session: Session | null) => void) | undefined;

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => {
    mocks.routeOptions.value = options;
    return options;
  },
  useNavigate: () => mocks.navigate,
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      onAuthStateChange: mocks.onAuthStateChange,
      updateUser: mocks.updateUser,
    },
  },
}));

import "@/routes/reset-password";

describe("password recovery screen", () => {
  beforeEach(() => {
    authListener = undefined;
    mocks.navigate.mockReset();
    mocks.updateUser.mockReset().mockResolvedValue({ error: null });
    mocks.onAuthStateChange.mockReset().mockImplementation((callback) => {
      authListener = callback;
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    });
  });

  it("returns to the email sign-in screen when the recovery link is invalid", async () => {
    window.location.hash = "";
    const ResetPassword = (mocks.routeOptions.value as { component: ComponentType }).component;
    render(<ResetPassword />);

    fireEvent.click(await screen.findByRole("button", { name: "Return to sign in" }));

    expect(mocks.navigate).toHaveBeenCalledWith({ to: "/desktop" });
  });

  it("allows password changes when Supabase reports a recovery session", async () => {
    window.location.hash = "";
    const ResetPassword = (mocks.routeOptions.value as { component: ComponentType }).component;
    render(<ResetPassword />);

    await waitFor(() => expect(authListener).toBeDefined());
    act(() => {
      authListener?.("PASSWORD_RECOVERY", {
        access_token: "recovery-token",
      } as Session);
    });

    fireEvent.change(await screen.findByLabelText("New password"), {
      target: { value: "new-password" },
    });
    fireEvent.change(screen.getByLabelText("Confirm password"), {
      target: { value: "new-password" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Update password" }));

    await waitFor(() => {
      expect(mocks.updateUser).toHaveBeenCalledWith({ password: "new-password" });
      expect(mocks.navigate).toHaveBeenCalledWith({ to: "/desktop" });
    });
  });
});
