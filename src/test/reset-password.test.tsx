import { fireEvent, render, screen } from "@testing-library/react";
import type { ComponentType } from "react";
import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  routeOptions: { value: null as unknown },
}));

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => {
    mocks.routeOptions.value = options;
    return options;
  },
  useNavigate: () => mocks.navigate,
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { updateUser: vi.fn() } },
}));

import "@/routes/reset-password";

describe("password recovery screen", () => {
  it("returns to the email sign-in screen when the recovery link is invalid", async () => {
    window.location.hash = "";
    const ResetPassword = (mocks.routeOptions.value as { component: ComponentType }).component;
    render(<ResetPassword />);

    fireEvent.click(await screen.findByRole("button", { name: "Return to sign in" }));

    expect(mocks.navigate).toHaveBeenCalledWith({ to: "/desktop" });
  });
});
