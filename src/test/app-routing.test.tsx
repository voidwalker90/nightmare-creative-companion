import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { desktopApps } from "@/lib/desktop";
import { routeTree } from "@/routeTree.gen";

// Match routes without running loaders or rendering: loaders may need a server or
// network the test run lacks, and jsdom never loads the stylesheets React waits on.
describe("App routing", () => {
  it("matches a page for / instead of falling back to not found", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    const matches = router.matchRoutes("/");

    expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
  });

  it.each([
    "/desktop",
    "/reset-password",
    "/home",
    "/files",
    "/settings",
    "/chat",
    "/nexus",
    "/games",
    "/studio",
    "/browser",
    "/anime",
    "/movies",
    "/app-store",
    "/app-creator",
    "/roblox-player",
    "/roblox-studio",
    "/admin",
    "/api/ai/stream",
    "/api/apps/generate",
    "/api/catalog/anime",
    "/api/catalog/apps",
    "/api/catalog/movies",
    "/api/games/generate",
    "/api/image",
  ])("matches the %s workspace route", (path) => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    const matches = router.matchRoutes(path);

    expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
  });

  it.each(desktopApps)("resolves the $name desktop app path", (app) => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    const matches = router.matchRoutes(app.path);

    expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
  });
});
