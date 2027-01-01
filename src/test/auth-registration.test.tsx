import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  signUp: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => mocks.navigate,
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { signUp: mocks.signUp } },
}));

vi.mock("@/integrations/lovable", () => ({
  lovable: { auth: { signInWithOAuth: vi.fn() } },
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
      "Email confirmation is still required",
    );
    expect(mocks.navigate).not.toHaveBeenCalled();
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
});
