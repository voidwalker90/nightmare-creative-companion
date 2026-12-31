import { createFileRoute } from "@tanstack/react-router";
import { searchAppCatalog } from "@/lib/app-catalog.server";
import { catalogQuery, runCatalogRequest } from "@/lib/catalog-api.server";

export const Route = createFileRoute("/api/catalog/apps")({
  server: {
    handlers: {
      GET: ({ request }) =>
        runCatalogRequest(request, "App Store", 10, (params) =>
          searchAppCatalog(catalogQuery(params, true)),
        ),
    },
  },
});
