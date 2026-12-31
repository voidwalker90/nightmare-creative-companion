import { createFileRoute } from "@tanstack/react-router";
import { catalogQuery, runCatalogRequest } from "@/lib/catalog-api.server";
import { searchAnimeCatalog } from "@/lib/anime-catalog.server";

export const Route = createFileRoute("/api/catalog/anime")({
  server: {
    handlers: {
      GET: ({ request }) =>
        runCatalogRequest(request, "Anime", 12, (params) =>
          searchAnimeCatalog(catalogQuery(params)),
        ),
    },
  },
});
