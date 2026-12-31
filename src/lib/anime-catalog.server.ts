import {
  allowCatalogRequest,
  CatalogError,
  fetchCatalogJson,
  getCached,
  plainCatalogText,
  safeHttpsUrl,
} from "@/lib/catalog-cache.server";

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

const query = `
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

type AniListMedia = Record<string, unknown>;

function dateString(value: unknown) {
  if (!value || typeof value !== "object") return null;
  const date = value as Record<string, unknown>;
  if (typeof date["year"] !== "number") return null;
  const month = typeof date["month"] === "number" ? `-${String(date["month"]).padStart(2, "0")}` : "";
  const day = typeof date["day"] === "number" && month ? `-${String(date["day"]).padStart(2, "0")}` : "";
  return `${date["year"]}${month}${day}`;
}

export function normalizeAnimeMedia(raw: AniListMedia): AnimeCatalogItem {
  const title = raw["title"] && typeof raw["title"] === "object" ? raw["title"] as Record<string, unknown> : {};
  const cover = raw["coverImage"] && typeof raw["coverImage"] === "object"
    ? raw["coverImage"] as Record<string, unknown>
    : {};
  const streamingEpisodes = Array.isArray(raw["streamingEpisodes"])
    ? raw["streamingEpisodes"].flatMap((entry) => {
      if (!entry || typeof entry !== "object") return [];
      const item = entry as Record<string, unknown>;
      const url = safeHttpsUrl(item["url"]);
      if (!url) return [];
      return [{
        title: plainCatalogText(item["title"], 160) || "Watch episode",
        url,
        site: plainCatalogText(item["site"], 80),
        thumbnail: safeHttpsUrl(item["thumbnail"]),
      }];
    }).slice(0, 12)
    : [];
  const providers = Array.isArray(raw["externalLinks"])
    ? raw["externalLinks"].flatMap((entry) => {
      if (!entry || typeof entry !== "object") return [];
      const item = entry as Record<string, unknown>;
      const url = safeHttpsUrl(item["url"]);
      if (!url || !["STREAMING", "INFO"].includes(String(item["type"]))) return [];
      const name = plainCatalogText(item["site"], 80);
      return name ? [{ name, url }] : [];
    }).slice(0, 12)
    : [];

  return {
    id: typeof raw["id"] === "number" ? raw["id"] : 0,
    title: plainCatalogText(title["english"] || title["romaji"] || title["native"], 240) || "Untitled",
    description: plainCatalogText(raw["description"], 1200),
    coverImage: safeHttpsUrl(cover["extraLarge"]) ?? safeHttpsUrl(cover["large"]),
    genres: Array.isArray(raw["genres"])
      ? raw["genres"].filter((genre): genre is string => typeof genre === "string").slice(0, 12)
      : [],
    episodes: typeof raw["episodes"] === "number" ? raw["episodes"] : null,
    season: typeof raw["season"] === "string" ? raw["season"] : null,
    seasonYear: typeof raw["seasonYear"] === "number" ? raw["seasonYear"] : null,
    startDate: dateString(raw["startDate"]),
    format: typeof raw["format"] === "string" ? raw["format"] : null,
    status: typeof raw["status"] === "string" ? raw["status"] : null,
    score: typeof raw["averageScore"] === "number" ? raw["averageScore"] : null,
    pageUrl: safeHttpsUrl(raw["siteUrl"]),
    streamingEpisodes,
    providers,
  };
}

export async function searchAnimeCatalog(search: string) {
  const term = search.trim().slice(0, 100);
  const key = `anilist:${term.toLowerCase() || "popular"}`;
  return getCached(key, 15 * 60_000, async () => {
    const limit = allowCatalogRequest("anilist-upstream", 20);
    if (!limit.allowed) {
      throw new CatalogError("Anime search is temporarily throttled to protect AniList.", 429, String(limit.retryAfter));
    }

    const payload = await fetchCatalogJson<{
      data?: { Page?: { media?: AniListMedia[] } };
      errors?: Array<{ message?: string; status?: number }>;
    }>("https://graphql.anilist.co", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        query,
        variables: {
          search: term || null,
          sort: [term ? "SEARCH_MATCH" : "POPULARITY_DESC"],
        },
      }),
    });
    if (payload.errors?.length || !Array.isArray(payload.data?.Page?.media)) {
      throw new CatalogError("AniList could not complete this anime search.", 502);
    }
    return {
      results: payload.data.Page.media.map(normalizeAnimeMedia),
      attribution: "Anime metadata from AniList. Adult titles are filtered; streaming links vary by title and region.",
    };
  });
}
