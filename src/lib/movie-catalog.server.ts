import {
  allowCatalogRequest,
  CatalogError,
  fetchCatalogJson,
  getCached,
  plainCatalogText,
  safeHttpsUrl,
} from "@/lib/catalog-cache.server";

export type MovieCatalogItem = {
  id: number;
  title: string;
  description: string;
  poster: string | null;
  releaseDate: string | null;
  genres: string[];
  score: number | null;
  voteCount: number;
};

type MovieRaw = {
  id: number;
  title?: string;
  overview?: string;
  poster_path?: string | null;
  release_date?: string;
  genre_ids?: number[];
  vote_average?: number;
  vote_count?: number;
};

type GenreResponse = { genres?: Array<{ id: number; name: string }> };
type SearchResponse = { results?: MovieRaw[] };
type Provider = { provider_id: number; provider_name: string; logo_path: string | null };
type ProvidersResponse = {
  results?: Record<string, {
    link?: string;
    flatrate?: Provider[];
    free?: Provider[];
    rent?: Provider[];
    buy?: Provider[];
  }>;
};

const posterRoot = "https://image.tmdb.org/t/p";

function readTMDBToken() {
  const token = process.env["TMDB_API_READ_ACCESS_TOKEN"]?.trim();
  if (!token) {
    throw new CatalogError(
      "Movie search needs TMDB_API_READ_ACCESS_TOKEN in server-side secrets.",
      503,
    );
  }
  return token;
}

async function tmdbGet<T>(path: string, params: Record<string, string> = {}) {
  const url = new URL(`https://api.themoviedb.org/3${path}`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  try {
    return await fetchCatalogJson<T>(url, {
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${readTMDBToken()}`,
      },
    });
  } catch (error) {
    if (error instanceof CatalogError && error.status === 502) {
      throw new CatalogError("TMDB is temporarily unavailable.", error.status, error.retryAfter);
    }
    if (error instanceof CatalogError && error.status === 401) {
      throw new CatalogError("TMDB rejected its server-side token. Verify the configured secret.", 503);
    }
    throw error;
  }
}

export function normalizeTMDBMovie(raw: MovieRaw, genreNames: Map<number, string>): MovieCatalogItem {
  return {
    id: raw.id,
    title: plainCatalogText(raw.title, 240) || "Untitled",
    description: plainCatalogText(raw.overview, 1200),
    poster: typeof raw.poster_path === "string" && raw.poster_path.startsWith("/")
      ? `${posterRoot}/w500${raw.poster_path}`
      : null,
    releaseDate: raw.release_date || null,
    genres: (raw.genre_ids ?? []).flatMap((id) => {
      const name = genreNames.get(id);
      return name ? [name] : [];
    }),
    score: typeof raw.vote_average === "number" ? raw.vote_average : null,
    voteCount: typeof raw.vote_count === "number" ? raw.vote_count : 0,
  };
}

export async function searchMovieCatalog(search: string) {
  const term = search.trim().slice(0, 100);
  const key = `tmdb:search:${term.toLowerCase() || "popular"}`;
  return getCached(key, 15 * 60_000, async () => {
    const limit = allowCatalogRequest("tmdb-upstream", 30);
    if (!limit.allowed) {
      throw new CatalogError("Movie search is temporarily throttled to protect TMDB.", 429, String(limit.retryAfter));
    }
    const baseParams = { include_adult: "false", language: "en-US", page: "1" };
    const [response, genres] = await Promise.all([
      tmdbGet<SearchResponse>(
        term ? "/search/movie" : "/movie/popular",
        term ? { ...baseParams, query: term } : baseParams,
      ),
      getCached("tmdb:movie-genres", 24 * 60 * 60_000, () =>
        tmdbGet<GenreResponse>("/genre/movie/list", { language: "en-US" }),
      ),
    ]);
    const genreNames = new Map((genres.genres ?? []).map(({ id, name }) => [id, name]));
    return {
      results: (response.results ?? []).slice(0, 20).map((movie) => normalizeTMDBMovie(movie, genreNames)),
      attribution: "This product uses the TMDB API but is not endorsed or certified by TMDB.",
    };
  });
}

export async function getMovieProviders(movieId: number, region: string) {
  const country = region.toUpperCase();
  if (!Number.isSafeInteger(movieId) || movieId < 1 || !/^[A-Z]{2}$/.test(country)) {
    throw new CatalogError("Choose a valid movie and two-letter region.", 400);
  }
  return getCached(`tmdb:providers:${movieId}:${country}`, 60 * 60_000, async () => {
    const limit = allowCatalogRequest("tmdb-upstream", 30);
    if (!limit.allowed) {
      throw new CatalogError("Provider lookup is temporarily throttled to protect TMDB.", 429, String(limit.retryAfter));
    }
    const response = await tmdbGet<ProvidersResponse>(`/movie/${movieId}/watch/providers`);
    const providers = response.results?.[country];
    const groups = ["flatrate", "free", "rent", "buy"] as const;
    return {
      region: country,
      link: safeHttpsUrl(providers?.link),
      providers: groups.flatMap((kind) => (providers?.[kind] ?? []).map((provider) => ({
        id: provider.provider_id,
        name: plainCatalogText(provider.provider_name, 120),
        logo: typeof provider.logo_path === "string" && provider.logo_path.startsWith("/")
          ? `${posterRoot}/w92${provider.logo_path}`
          : null,
        kind,
      }))),
      attribution: "Streaming availability is supplied by TMDB, varies by region, and may change. Confirm with the provider.",
    };
  });
}
