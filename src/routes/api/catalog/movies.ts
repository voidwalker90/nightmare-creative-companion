import { createFileRoute } from "@tanstack/react-router";
import { catalogQuery, runCatalogRequest } from "@/lib/catalog-api.server";
import { CatalogError } from "@/lib/catalog-cache.server";
import { getMovieProviders, searchMovieCatalog } from "@/lib/movie-catalog.server";

export const Route = createFileRoute("/api/catalog/movies")({
  server: {
    handlers: {
      GET: ({ request }) =>
        runCatalogRequest(request, "Movies", 20, (params) => {
          const id = params.get("id");
          if (id !== null) {
            if (!/^\d{1,10}$/.test(id)) throw new CatalogError("Choose a valid movie.", 400);
            return getMovieProviders(Number(id), params.get("region") ?? "US");
          }
          return searchMovieCatalog(catalogQuery(params));
        }),
    },
  },
});
