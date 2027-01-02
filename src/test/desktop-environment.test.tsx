import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/auth-provider", () => ({
  useAuth: () => ({
    profile: null,
    isAdmin: false,
    signOut: vi.fn(),
    user: {
      id: "test-user",
      is_anonymous: false,
      user_metadata: { display_name: "Test user" },
    },
  }),
}));

import { DesktopEnvironment } from "@/components/desktop-environment";

describe("desktop app windows", () => {
  it("renders app pages in the authenticated desktop instead of a nested iframe", () => {
    render(<DesktopEnvironment />);

    fireEvent.click(screen.getByRole("button", { name: "ROBLOX Player" }));

    expect(screen.getByRole("region", { name: "ROBLOX Player application window" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Launch Roblox" })).toBeVisible();
    expect(document.querySelector("iframe")).toBeNull();
  });
});
