type CacheEntry = { expiresAt: number; value: unknown };
type RateEntry = { startedAt: number; count: number };

export type AnimeCatalogItem = {
  id: number;
  title: string;
  description: string;
  coverImage: string | null;
  genres: string[];
  episodes: number | null;
  season: string | null;
  seasonYear: number | null;
  startDate: string | null;
  format: string | null;
  status: string | null;
  score: number | null;
  pageUrl: string | null;
  streamingEpisodes: Array<{ title: string; url: string; site: string; thumbnail: string | null }>;
  providers: Array<{ name: string; url: string }>;
};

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

export type AppCatalogItem = {
  id: number;
  name: string;
  developer: string | null;
  description: string;
  icon: string | null;
  screenshots: string[];
  genre: string | null;
  rating: number | null;
  ratingCount: number;
  releaseDate: string | null;
  storeUrl: string;
  developerUrl: string | null;
  price: number | null;
};

const memoryCache = new Map<string, CacheEntry>();
const rateWindows = new Map<string, RateEntry>();
const inFlight = new Map<string, Promise<unknown>>();

const animeQuery = `
query SearchAnime($search: String, $sort: [MediaSort!]) {
  Page(page: 1, perPage: 20) {
    media(search: $search, type: ANIME, isAdult: false, sort: $sort) {
      id
      title { romaji english native }
      description(asHtml: false)
      genres
      episodes
      season
      seasonYear
      startDate { year month day }
      format
      status
      averageScore
      siteUrl
      coverImage { large extraLarge }
      streamingEpisodes { title thumbnail url site }
      externalLinks { site url type }
    }
  }
}`;

export function allowCatalogRequest(key: string, limit = 24, intervalMs = 60_000) {
  const now = Date.now();
  const current = rateWindows.get(key);
  if (!current || now - current.startedAt >= intervalMs) {
    rateWindows.set(key, { startedAt: now, count: 1 });
    return { allowed: true, retryAfter: 0 };
  }
  if (current.count >= limit) {
    return {
      allowed: false,
      retryAfter: Math.max(1, Math.ceil((intervalMs - (now - current.startedAt)) / 1000)),
    };
  }
  current.count += 1;
  return { allowed: true, retryAfter: 0 };
}

async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const entry = memoryCache.get(key);
  if (entry && entry.expiresAt > now) return entry.value as T;
  const pending = inFlight.get(key);
  if (pending) return pending as Promise<T>;

  const request = load()
    .then((value) => {
      if (memoryCache.size > 500) {
        for (const [cacheKey, cacheEntry] of memoryCache) {
          if (cacheEntry.expiresAt <= Date.now()) memoryCache.delete(cacheKey);
        }
      }
      memoryCache.set(key, { expiresAt: Date.now() + ttlMs, value });
      return value;
    })
    .finally(() => inFlight.delete(key));
  inFlight.set(key, request);
  return request;
}

function safeHttpsUrl(value: unknown) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function plainText(value: unknown, maxLength: number) {
  if (typeof value !== "string") return "";
  return value
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

export function normalizeAnimeMedia(raw: Record<string, unknown>): AnimeCatalogItem {
  const title = raw["title"] && typeof raw["title"] === "object" ? raw["title"] as Record<string, unknown> : {};
  const cover = raw["coverImage"] && typeof raw["coverImage"] === "object"
    ? raw["coverImage"] as Record<string, unknown>
    : {};
  const startDate = raw["startDate"] && typeof raw["startDate"] === "object"
    ? raw["startDate"] as Record<string, unknown>
    : {};
  const dateParts = [startDate["year"], startDate["month"], startDate["day"]]
    .filter((part): part is number => typeof part === "number")
    .map((part) => String(part).padStart(2, "0"));
  const streamingEpisodes = Array.isArray(raw["streamingEpisodes"])
    ? raw["streamingEpisodes"].flatMap((entry) => {
      if (!entry || typeof entry !== "object") return [];
      const item = entry as Record<string, unknown>;
      const url = safeHttpsUrl(item["url"]);
      if (!url) return [];
      return [{
        title: plainText(item["title"], 160) || "Watch episode",
        url,
        site: plainText(item["site"], 80),
        thumbnail: safeHttpsUrl(item["thumbnail"]),
      }];
    }).slice(0, 12)
    : [];
  const providers = Array.isArray(raw["externalLinks"])
    ? raw["externalLinks"].flatMap((entry) => {
      if (!entry || typeof entry !== "object") return [];
      const item = entry as Record<string, unknown>;
      const url = safeHttpsUrl(item["url"]);
      const type = typeof item["type"] === "string" ? item["type"] : "";
      if (!url || !["STREAMING", "INFO"].includes(type)) return [];
      return [{ name: plainText(item["site"], 80), url }];
    }).slice(0, 12)
    : [];

  return {
    id: typeof raw["id"] === "number" ? raw["id"] : 0,
    title: plainText(title["english"] || title["romaji"] || title["native"], 240) || "Untitled",
    description: plainText(raw["description"], 1200),
    coverImage: safeHttpsUrl(cover["extraLarge"]) ?? safeHttpsUrl(cover["large"]),
    genres: Array.isArray(raw["genres"])
      ? raw["genres"].filter((genre): genre is string => typeof genre === "string").slice(0, 12)
      : [],
    episodes: typeof raw["episodes"] === "number" ? raw["episodes"] : null,
    season: typeof raw["season"] === "string" ? raw["season"] : null,
    seasonYear: typeof raw["seasonYear"] === "number" ? raw["seasonYear"] : null,
    startDate: dateParts.length ? dateParts.join("-") : null,
    format: typeof raw["format"] === "string" ? raw["format"] : null,
    status: typeof raw["status"] === "string" ? raw["status"] : null,
    score: typeof raw["averageScore"] === "number" ? raw["averageScore"] : null,
    pageUrl: safeHttpsUrl(raw["siteUrl"]),
    streamingEpisodes,
    providers,
  };
}

export async function searchAnimeCatalog(query: string) {
  const normalized = query.trim().slice(0, 100);
  const key = `anime:${normalized.toLowerCase() || "popular"}`;
  return cached(key, 10 * 60_000, async () => {
    const response = await fetch("https://graphql.anilist.co", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        query: animeQuery,
        variables: {
          search: normalized || null,
          sort: [normalized ? "SEARCH_MATCH" : "POPULARITY_DESC"],
        },
      }),
      signal: AbortSignal.timeout(8_000),
    });
    if (response.status === 429) {
      const retryAfter = response.headers.get("retry-after");
      throw new CatalogError(
        "Anime search is rate limited by AniList. Please wait and try again.",
        429,
        retryAfter,
      );
    }
    if (!response.ok) throw new CatalogError("AniList is temporarily unavailable.", 502);
    const payload = await response.json() as {
      data?: { Page?: { media?: Array<Record<string, unknown>> } };
      errors?: Array<{ message?: string }>;
    };
    if (payload.errors?.length) {
      throw new CatalogError("AniList could not complete this search.", 502);
    }
    const results = (payload.data?.Page?.media ?? []).map(normalizeAnimeMedia);
    return { results, attribution: "Anime metadata provided by AniList." };
  });
}

type TMDBMovieRaw = {
  id: number;
  title?: string;
  overview?: string;
  poster_path?: string | null;
  release_date?: string;
  genre_ids?: number[];
  vote_average?: number;
  vote_count?: number;
};

const tmdbImageBase = "https://image.tmdb.org/t/p/w500";

export function normalizeTMDBMovie(raw: TMDBMovieRaw, genreNames: Map<number, string>): MovieCatalogItem {
  return {
    id: raw["id"],
    title: plainText(raw["title"], 240) || "Untitled",
    description: plainText(raw["overview"], 1200),
    poster: raw["poster_path"] ? `${tmdbImageBase}${raw["poster_path"]}` : null,
    releaseDate: raw["release_date"] || null,
    genres: (raw["genre_ids"] ?? []).flatMap((id) => {
      const name = genreNames.get(id);
      return name ? [name] : [];
    }),
    score: typeof raw["vote_average"] === "number" ? raw["vote_average"] : null,
    voteCount: typeof raw["vote_count"] === "number" ? raw["vote_count"] : 0,
  };
}

function tmdbToken() {
  const token = process.env["TMDB_API_READ_ACCESS_TOKEN"]?.trim();
  if (!token) {
    throw new CatalogError(
      "Movie search is not configured. Add TMDB_API_READ_ACCESS_TOKEN to server-side secrets.",
      503,
    );
  }
  return token;
}

async function tmdbGet<T>(path: string, params: Record<string, string> = {}) {
  const url = new URL(`https://api.themoviedb.org/3${path}`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  const response = await fetch(url, {
    headers: { Accept: "application/json", Authorization: `Bearer ${tmdbToken()}` },
    signal: AbortSignal.timeout(8_000),
  });
  if (response.status === 429) {
    throw new CatalogError(
      "Movie search is rate limited by TMDB. Please wait and try again.",
      429,
      response.headers.get("retry-after"),
    );
  }
  if (response.status === 401) {
    throw new CatalogError("TMDB credentials are invalid. Check the server-side secret.", 503);
  }
  if (!response.ok) throw new CatalogError("TMDB is temporarily unavailable.", 502);
  return await response.json() as T;
}

type TMDBGenreResponse = { genres?: Array<{ id: number; name: string }> };
type TMDBSearchResponse = { results?: TMDBMovieRaw[] };
type TMDBProvidersResponse = {
  results?: Record<string, {
    link?: string;
    flatrate?: Array<{ provider_id: number; provider_name: string; logo_path: string | null }>;
    rent?: Array<{ provider_id: number; provider_name: string; logo_path: string | null }>;
    buy?: Array<{ provider_id: number; provider_name: string; logo_path: string | null }>;
    free?: Array<{ provider_id: number; provider_name: string; logo_path: string | null }>;
  }>;
};
type TMDBWatchRegion = NonNullable<NonNullable<TMDBProvidersResponse["results"]>[string]>;

export async function searchMovieCatalog(query: string) {
  const normalized = query.trim().slice(0, 100);
  const key = `movies:${normalized.toLowerCase() || "popular"}`;
  return cached(key, 15 * 60_000, async () => {
    const params = { language: "en-US", page: "1", include_adult: "false" };
    const [search, genreResponse] = await Promise.all([
      tmdbGet<TMDBSearchResponse>(
        normalized ? "/search/movie" : "/movie/popular",
        normalized ? { ...params, query: normalized } : params,
      ),
      cached("tmdb:genres", 24 * 60 * 60_000, () => tmdbGet<TMDBGenreResponse>("/genre/movie/list", { language: "en-US" })),
    ]);
    const genreNames = new Map((genreResponse.genres ?? []).map((genre) => [genre.id, genre.name]));
    return {
      results: (search.results ?? []).slice(0, 20).map((movie) => normalizeTMDBMovie(movie, genreNames)),
      attribution: "This product uses the TMDB API but is not endorsed or certified by TMDB.",
    };
  });
}

const regionPattern = /^[A-Z]{2}$/;

export async function getMovieProviders(id: number, region: string) {
  const normalizedRegion = region.toUpperCase();
  if (!Number.isSafeInteger(id) || id < 1 || !regionPattern.test(normalizedRegion)) {
    throw new CatalogError("Choose a valid movie and region.", 400);
  }
  return cached(`movie-providers:${id}:${normalizedRegion}`, 60 * 60_000, async () => {
    const payload = await tmdbGet<TMDBProvidersResponse>(`/movie/${id}/watch/providers`);
    const providers = payload.results?.[normalizedRegion];
    const providerList: TMDBWatchRegion | null =
      providers && typeof providers === "object" ? providers : null;
    const items = (["flatrate", "free", "rent", "buy"] as const).flatMap((kind) =>
      providerList?.[kind]?.map((provider) => ({
        id: provider.provider_id,
        name: plainText(provider.provider_name, 120),
        logo: provider.logo_path ? `${tmdbImageBase.replace("/w500", "/w92")}${provider.logo_path}` : null,
        kind,
      })) ?? [],
    );
    return {
      region: normalizedRegion,
      providers: items,
      link: safeHttpsUrl(providers?.link),
      attribution: "Availability varies by region and may change. Verify with the provider.",
    };
  });
}

type ITunesItemRaw = {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  description?: string;
  artworkUrl512?: string;
  artworkUrl100?: string;
  screenshotUrls?: string[];
  primaryGenreName?: string;
  averageUserRating?: number;
  userRatingCount?: number;
  releaseDate?: string;
  trackViewUrl?: string;
  sellerUrl?: string;
  price?: number;
};

export function normalizeITunesApp(raw: ITunesItemRaw): AppCatalogItem | null {
  const storeUrl = safeHttpsUrl(raw["trackViewUrl"]);
  if (!storeUrl || !storeUrl.includes("apps.apple.com/")) return null;
  return {
    id: typeof raw["trackId"] === "number" ? raw["trackId"] : 0,
    name: plainText(raw["trackName"], 180) || "Unknown app",
    developer: plainText(raw["artistName"], 180) || null,
    description: plainText(raw["description"], 800),
    icon: safeHttpsUrl(raw["artworkUrl512"]) ?? safeHttpsUrl(raw["artworkUrl100"]),
    screenshots: Array.isArray(raw["screenshotUrls"])
      ? raw["screenshotUrls"].flatMap((url) => {
        const safe = safeHttpsUrl(url);
        return safe ? [safe] : [];
      }).slice(0, 5)
      : [],
    genre: plainText(raw["primaryGenreName"], 80) || null,
    rating: typeof raw["averageUserRating"] === "number" ? raw["averageUserRating"] : null,
    ratingCount: typeof raw["userRatingCount"] === "number" ? raw["userRatingCount"] : 0,
    releaseDate: raw["releaseDate"] || null,
    storeUrl,
    developerUrl: safeHttpsUrl(raw["sellerUrl"]),
    price: typeof raw["price"] === "number" ? raw["price"] : null,
  };
}

type ITunesSearchResponse = { results?: ITunesItemRaw[] };

export async function searchAppCatalog(query: string) {
  const normalized = query.trim().slice(0, 100);
  if (normalized.length < 2) {
    throw new CatalogError("Enter at least two characters to search apps.", 400);
  }
  const key = `apps:${normalized.toLowerCase()}`;
  return cached(key, 30 * 60_000, async () => {
    const url = new URL("https://itunes.apple.com/search");
    url.searchParams.set("term", normalized);
    url.searchParams.set("entity", "software");
    url.searchParams.set("country", "us");
    url.searchParams.set("limit", "50");
    const response = await fetch(url, { signal: AbortSignal.timeout(8_000) });
    if (response.status === 429) {
      throw new CatalogError("The app catalogue is rate limited. Please wait and try again.", 429, response.headers.get("retry-after"));
    }
    if (!response.ok) throw new CatalogError("The app catalogue is temporarily unavailable.", 502);
    const payload = await response.json() as ITunesSearchResponse;
    return {
      results: (payload.results ?? []).flatMap((item) => {
        const app = normalizeITunesApp(item);
        return app ? [app] : [];
      }),
      country: "US",
      attribution: "App information, ratings, and screenshots provided by Apple’s Search API.",
    };
  });
}

export class CatalogError extends Error {
  constructor(message: string, readonly status: number, readonly retryAfter?: string | null) {
    super(message);
    this.name = "CatalogError";
  }
}
