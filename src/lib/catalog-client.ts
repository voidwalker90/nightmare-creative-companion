import type { AnimeCatalogItem } from "@/lib/anime-catalog.server";
import type { AppCatalogItem } from "@/lib/app-catalog.server";
import type { MovieCatalogItem } from "@/lib/movie-catalog.server";
import { supabase } from "@/integrations/supabase/client";

async function catalogGet<T>(path: string, params: Record<string, string> = {}) {
  const { data } = await supabase.auth.getSession();
  const accessToken = data.session?.access_token;
  if (!accessToken) throw new Error("Sign in to browse the catalogue.");

  const url = new URL(path, window.location.origin);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const payload = await response.json().catch(() => null) as (T & { error?: string }) | null;
  if (!response.ok) {
    throw new Error(payload?.error ?? "The catalogue request failed. Please try again.");
  }
  if (!payload) throw new Error("The catalogue returned an invalid response.");
  return payload as T;
}

export type AnimeCatalogResponse = {
  results: AnimeCatalogItem[];
  attribution: string;
};

export type MovieCatalogResponse = {
  results: MovieCatalogItem[];
  attribution: string;
};

export type MovieProvidersResponse = {
  region: string;
  link: string | null;
  providers: Array<{
    id: number;
    name: string;
    logo: string | null;
    kind: "flatrate" | "free" | "rent" | "buy";
  }>;
  attribution: string;
};

export type AppCatalogResponse = {
  results: AppCatalogItem[];
  country: string;
  attribution: string;
};

export function fetchAnimeCatalog(query = "") {
  return catalogGet<AnimeCatalogResponse>("/api/catalog/anime", { q: query });
}

export function fetchMovieCatalog(query = "") {
  return catalogGet<MovieCatalogResponse>("/api/catalog/movies", { q: query });
}

export function fetchMovieProviders(id: number, region: string) {
  return catalogGet<MovieProvidersResponse>("/api/catalog/movies", {
    id: String(id),
    region,
  });
}

export function fetchAppCatalog(query: string) {
  return catalogGet<AppCatalogResponse>("/api/catalog/apps", { q: query });
}
