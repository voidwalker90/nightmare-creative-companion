import {
  allowCatalogRequest,
  CatalogError,
  fetchCatalogJson,
  getCached,
  plainCatalogText,
  safeHttpsUrl,
} from "@/lib/catalog-cache.server";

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

type ITunesItem = {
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

type ITunesSearchResponse = { results?: ITunesItem[] };

export function normalizeAppListing(raw: ITunesItem): AppCatalogItem | null {
  const storeUrl = safeHttpsUrl(raw.trackViewUrl);
  if (!storeUrl || new URL(storeUrl).hostname !== "apps.apple.com") return null;
  return {
    id: typeof raw.trackId === "number" ? raw.trackId : 0,
    name: plainCatalogText(raw.trackName, 180) || "Unknown app",
    developer: plainCatalogText(raw.artistName, 180) || null,
    description: plainCatalogText(raw.description, 800),
    icon: safeHttpsUrl(raw.artworkUrl512) ?? safeHttpsUrl(raw.artworkUrl100),
    screenshots: Array.isArray(raw.screenshotUrls)
      ? raw.screenshotUrls.flatMap((screenshot) => {
        const url = safeHttpsUrl(screenshot);
        return url ? [url] : [];
      }).slice(0, 5)
      : [],
    genre: plainCatalogText(raw.primaryGenreName, 80) || null,
    rating: typeof raw.averageUserRating === "number" ? raw.averageUserRating : null,
    ratingCount: typeof raw.userRatingCount === "number" ? raw.userRatingCount : 0,
    releaseDate: raw.releaseDate || null,
    storeUrl,
    developerUrl: safeHttpsUrl(raw.sellerUrl),
    price: typeof raw.price === "number" ? raw.price : null,
  };
}

export async function searchAppCatalog(search: string) {
  const term = search.trim().slice(0, 100);
  if (term.length < 2) throw new CatalogError("Search using at least two characters.", 400);
  const key = `itunes:${term.toLowerCase()}`;
  return getCached(key, 30 * 60_000, async () => {
    const limit = allowCatalogRequest("itunes-upstream", 15);
    if (!limit.allowed) {
      throw new CatalogError("App search is temporarily throttled to protect Apple’s catalogue.", 429, String(limit.retryAfter));
    }
    const url = new URL("https://itunes.apple.com/search");
    url.searchParams.set("term", term);
    url.searchParams.set("entity", "software");
    url.searchParams.set("country", "us");
    url.searchParams.set("limit", "50");
    const response = await fetchCatalogJson<ITunesSearchResponse>(url);
    return {
      results: (response.results ?? []).flatMap((raw) => {
        const listing = normalizeAppListing(raw);
        return listing ? [listing] : [];
      }),
      country: "US",
      attribution: "Application metadata, screenshots, prices and ratings from Apple’s Search API. Listings link to the official App Store.",
    };
  });
}
