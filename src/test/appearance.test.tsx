import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Route } from "@/routes/_authenticated/settings";

vi.mock("@/components/auth-provider", () => ({
  useAuth: () => ({ profile: null, user: null, signOut: vi.fn() }),
}));

const SettingsPage = Route.options.component;
const storedValues = new Map<string, string>();
const storageMock: Storage = {
  get length() {
    return storedValues.size;
  },
  clear: () => storedValues.clear(),
  getItem: (key) => storedValues.get(key) ?? null,
  key: (index) => Array.from(storedValues.keys())[index] ?? null,
  removeItem: (key) => storedValues.delete(key),
  setItem: (key, value) => storedValues.set(key, String(value)),
};

describe("Customization Studio controls", () => {
  beforeEach(() => {
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      value: storageMock,
    });
    storageMock.clear();
    delete document.documentElement.dataset["accent"];
    delete document.documentElement.dataset["wallpaper"];
    delete document.documentElement.dataset["sidebarStyle"];
    delete document.documentElement.dataset["sidebarDensity"];
    delete document.documentElement.dataset["dashboardLayout"];
  });

  afterEach(() => cleanup());

  it("applies selected appearance settings and persists them on this device", () => {
    if (!SettingsPage) throw new Error("Settings route has no page component.");
    render(<SettingsPage />);

    fireEvent.change(screen.getByLabelText("Accent color"), {
      target: { value: "cyan" },
    });
    fireEvent.change(screen.getByLabelText("Desktop wallpaper"), {
      target: { value: "aurora" },
    });
    fireEvent.change(screen.getByLabelText("Dashboard layout"), {
      target: { value: "compact" },
    });
    fireEvent.change(screen.getByLabelText("Sidebar appearance"), {
      target: { value: "solid" },
    });
    fireEvent.change(screen.getByLabelText("Sidebar density"), {
      target: { value: "compact" },
    });

    expect(document.documentElement).toHaveAttribute("data-accent", "cyan");
    expect(document.documentElement).toHaveAttribute("data-wallpaper", "aurora");
    expect(document.documentElement).toHaveAttribute("data-dashboard-layout", "compact");
    expect(document.documentElement).toHaveAttribute("data-sidebar-style", "solid");
    expect(document.documentElement).toHaveAttribute("data-sidebar-density", "compact");
    expect(storageMock.getItem("nightmare.appearance.v1")).toContain('"sidebarDensity":"compact"');
  });

  it("retains saved customization when loading older settings without sidebar density", () => {
    if (!SettingsPage) throw new Error("Settings route has no page component.");
    storageMock.setItem(
      "nightmare.appearance.v1",
      JSON.stringify({
        accent: "gold",
        wallpaper: "horizon",
        sidebar: "solid",
        layout: "compact",
      }),
    );

    render(<SettingsPage />);

    expect(screen.getByLabelText("Accent color")).toHaveValue("gold");
    expect(screen.getByLabelText("Sidebar density")).toHaveValue("comfortable");
    expect(document.documentElement).toHaveAttribute("data-accent", "gold");
    expect(document.documentElement).toHaveAttribute("data-sidebar-density", "comfortable");
  });
});
