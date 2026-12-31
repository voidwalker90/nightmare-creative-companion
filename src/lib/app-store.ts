import { z } from "zod";
import type { AppCatalogItem } from "@/lib/app-catalog.server";

export const appCategories = [
  { name: "Popular Apps", search: "popular apps" },
  { name: "Games", search: "popular games" },
  { name: "Social Media", search: "social networking" },
  { name: "Music", search: "music streaming" },
  { name: "Entertainment", search: "video entertainment" },
  { name: "Education", search: "education learning" },
  { name: "Browsers", search: "web browser" },
  { name: "Productivity", search: "productivity" },
  { name: "AI Applications", search: "artificial intelligence assistant" },
  { name: "Developer Tools", search: "developer coding tools" },
] as const;

export type GooglePlayApp = {
  id: string;
  name: string;
  developer: string;
  category: string;
  packageId: string;
  installPrice: "free" | "paid";
  priceNote: string;
  description: string;
  launchUrl?: string;
};

export const googlePlayApps: GooglePlayApp[] = [
  {
    id: "roblox",
    name: "Roblox",
    developer: "Roblox Corporation",
    category: "Games",
    packageId: "com.roblox.client",
    installPrice: "free",
    priceNote: "Free to install; in-app purchases may apply.",
    description: "Play experiences created by the Roblox community. Roblox handles account access and installation.",
    launchUrl: "https://www.roblox.com/home",
  },
  {
    id: "minecraft",
    name: "Minecraft",
    developer: "Mojang",
    category: "Games",
    packageId: "com.mojang.minecraftpe",
    installPrice: "paid",
    priceNote: "Paid app. Google Play shows the current price and currency for your region before checkout.",
    description: "The official Minecraft mobile game. Purchase and installation are completed only through Google Play.",
    launchUrl: "https://www.minecraft.net/",
  },
  {
    id: "discord",
    name: "Discord",
    developer: "Discord Inc.",
    category: "Social Media",
    packageId: "com.discord",
    installPrice: "free",
    priceNote: "Free to install; optional paid subscriptions may be offered.",
    description: "Official Discord mobile application for communities and direct messages.",
    launchUrl: "https://discord.com/app",
  },
  {
    id: "youtube",
    name: "YouTube",
    developer: "Google LLC",
    category: "Entertainment",
    packageId: "com.google.android.youtube",
    installPrice: "free",
    priceNote: "Free to install; optional paid subscriptions may be offered.",
    description: "Official YouTube application. Content and subscriptions are managed by Google.",
    launchUrl: "https://www.youtube.com/",
  },
  {
    id: "spotify",
    name: "Spotify",
    developer: "Spotify AB",
    category: "Music",
    packageId: "com.spotify.music",
    installPrice: "free",
    priceNote: "Free to install; paid subscription plans may be offered.",
    description: "Official Spotify music and podcast application.",
    launchUrl: "https://open.spotify.com/",
  },
  {
    id: "netflix",
    name: "Netflix",
    developer: "Netflix, Inc.",
    category: "Entertainment",
    packageId: "com.netflix.mediaclient",
    installPrice: "free",
    priceNote: "Free to install; a Netflix subscription is required for streaming.",
    description: "Official Netflix application. Streaming access requires a subscription.",
    launchUrl: "https://www.netflix.com/",
  },
  {
    id: "chrome",
    name: "Google Chrome",
    developer: "Google LLC",
    category: "Browsers",
    packageId: "com.android.chrome",
    installPrice: "free",
    priceNote: "Free to install.",
    description: "Official Google Chrome browser for Android.",
    launchUrl: "https://www.google.com/chrome/",
  },
  {
    id: "canva",
    name: "Canva",
    developer: "Canva",
    category: "Productivity",
    packageId: "com.canva.editor",
    installPrice: "free",
    priceNote: "Free to install; optional paid plans and features may be offered.",
    description: "Official Canva design and publishing application.",
    launchUrl: "https://www.canva.com/",
  },
  {
    id: "khan-academy",
    name: "Khan Academy",
    developer: "Khan Academy",
    category: "Education",
    packageId: "org.khanacademy.android",
    installPrice: "free",
    priceNote: "Free to install; confirm availability in Google Play.",
    description: "Official Khan Academy learning application.",
    launchUrl: "https://www.khanacademy.org/",
  },
  {
    id: "chatgpt",
    name: "ChatGPT",
    developer: "OpenAI",
    category: "AI Applications",
    packageId: "com.openai.chatgpt",
    installPrice: "free",
    priceNote: "Free to install; optional paid plans may be offered.",
    description: "Official ChatGPT application by OpenAI.",
    launchUrl: "https://chatgpt.com/",
  },
];

export function googlePlayListingUrl(app: Pick<GooglePlayApp, "packageId">) {
  const url = new URL("https://play.google.com/store/apps/details");
  url.searchParams.set("id", app.packageId);
  return url.toString();
}

export function searchGooglePlayUrl(query: string) {
  const url = new URL("https://play.google.com/store/search");
  url.searchParams.set("q", query);
  url.searchParams.set("c", "apps");
  return url.toString();
}

const savedAppSchema = z.object({
  id: z.number().int().nonnegative(),
  name: z.string().max(180),
  developer: z.string().max(180).nullable(),
  description: z.string().max(800),
  icon: z.string().url().nullable(),
  screenshots: z.array(z.string().url()).max(5),
  genre: z.string().max(80).nullable(),
  rating: z.number().min(0).max(5).nullable(),
  ratingCount: z.number().int().nonnegative(),
  releaseDate: z.string().nullable(),
  storeUrl: z.string().url(),
  developerUrl: z.string().url().nullable(),
  price: z.number().nonnegative().nullable(),
});

const pinnedAppsKey = "nightmare.app-store.pinned.v1";
const pinnedPlayAppsKey = "nightmare.play-store.pinned.v1";

export function readPinnedPlayIds() {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(pinnedPlayAppsKey) ?? "[]");
    if (!Array.isArray(saved)) return [];
    const knownIds = new Set(googlePlayApps.map((app) => app.id));
    return saved
      .filter((id): id is string => typeof id === "string" && knownIds.has(id))
      .slice(0, googlePlayApps.length);
  } catch (error) {
    console.error("[NIGHTMARE App Store] Could not load Android shortcuts.", error);
    return [];
  }
}

export function writePinnedPlayIds(ids: string[]) {
  const knownIds = new Set(googlePlayApps.map((app) => app.id));
  const validIds = ids.filter((id) => knownIds.has(id)).slice(0, googlePlayApps.length);
  try {
    localStorage.setItem(pinnedPlayAppsKey, JSON.stringify(validIds));
  } catch (error) {
    console.error("[NIGHTMARE App Store] Could not save Android shortcuts.", error);
    throw new Error("Android shortcuts could not be saved on this device.");
  }
}

export function readPinnedApps(): AppCatalogItem[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(pinnedAppsKey) ?? "[]");
    if (!Array.isArray(saved)) return [];
    return saved
      .flatMap((item) => {
        const parsed = savedAppSchema.safeParse(item);
        if (!parsed.success) return [];
        try {
          const storeUrl = new URL(parsed.data.storeUrl);
          const storeHost = storeUrl.hostname;
          if (storeHost !== "apps.apple.com") return [];
          if (storeUrl.protocol !== "https:") return [];
          const secureUrl = (value: string | null) => {
            if (!value) return null;
            try {
              const url = new URL(value);
              return url.protocol === "https:" ? url.toString() : null;
            } catch {
              return null;
            }
          };
          return [{
            ...parsed.data,
            icon: secureUrl(parsed.data.icon),
            screenshots: parsed.data.screenshots.flatMap((url) => {
              const safe = secureUrl(url);
              return safe ? [safe] : [];
            }),
            developerUrl: secureUrl(parsed.data.developerUrl),
          }];
        } catch {
          return [];
        }
      })
      .slice(0, 50);
  } catch (error) {
    console.error("[NIGHTMARE App Store] Could not load pinned apps.", error);
    return [];
  }
}

export function writePinnedApps(apps: AppCatalogItem[]) {
  try {
    localStorage.setItem(pinnedAppsKey, JSON.stringify(apps.slice(0, 50)));
  } catch (error) {
    console.error("[NIGHTMARE App Store] Could not save pinned apps.", error);
    throw new Error("Pinned apps could not be saved on this device.");
  }
}

export function microsoftStoreSearchUrl(name: string) {
  const url = new URL("https://apps.microsoft.com/search");
  url.searchParams.set("query", name);
  return url.toString();
}

export function sortAppListings(apps: AppCatalogItem[], sort: "match" | "rating" | "recent") {
  return [...apps].sort((left, right) => {
    if (sort === "rating") {
      return (right.rating ?? -1) - (left.rating ?? -1) || right.ratingCount - left.ratingCount;
    }
    if (sort === "recent") {
      return Date.parse(right.releaseDate ?? "") - Date.parse(left.releaseDate ?? "");
    }
    return 0;
  });
}
