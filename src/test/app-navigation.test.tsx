import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/components/auth-provider", () => ({
  useAuth: () => ({
    user: null,
    profile: { display_name: "Test Operator" },
    isAdmin: true,
    signOut: vi.fn(),
  }),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => {
      throw new Error("No database call is expected in navigation tests.");
    },
  },
}));

import { AppShell } from "@/components/app-shell";

const destinations = [
  ["Desktop", "/desktop"],
  ["Home", "/home"],
  ["CHAT", "/chat"],
  ["NIGHTMARE NEXUS", "/nexus"],
  ["Browser", "/browser"],
  ["Games", "/games"],
  ["Anime Center", "/anime"],
  ["Movie Center", "/movies"],
  ["App Store", "/app-store"],
  ["Roblox Player", "/roblox-player"],
  ["Roblox Studio", "/roblox-studio"],
  ["Game Creator", "/studio"],
  ["Administrator", "/admin"],
] as const;

async function renderWorkspace() {
  const rootRoute = createRootRoute({ component: () => <AppShell /> });
  const routes = destinations.map(([label, path]) =>
    createRoute({
      getParentRoute: () => rootRoute,
      path,
      component: () => <div data-testid="current-route">{label}</div>,
    }),
  );
  const routeTree = rootRoute.addChildren(routes);
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ["/desktop"] }),
  });
  await router.load();
  const queryClient = new QueryClient();

  return {
    router,
    ...render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    ),
  };
}

describe("workspace navigation destinations", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it.each(destinations)("opens %s at its route from desktop navigation", async (label, path) => {
    const { router } = await renderWorkspace();

    fireEvent.click(screen.getByRole("link", { name: label }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(path);
    });
  });

  it.each(destinations)("opens %s at its route from mobile navigation", async (label, path) => {
    const { router } = await renderWorkspace();
    fireEvent.click(screen.getByRole("button", { name: "Open navigation" }));
    const navigationDialog = await screen.findByRole("dialog", { name: "Workspace navigation" });

    fireEvent.click(within(navigationDialog).getByRole("link", { name: label }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(path);
    });
  });
});
