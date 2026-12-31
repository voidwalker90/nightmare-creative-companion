type CacheEntry = { expiresAt: number; value: unknown };
type RateWindow = { startedAt: number; count: number };

const cache = new Map<string, CacheEntry>();
const pending = new Map<string, Promise<unknown>>();
const rateWindows = new Map<string, RateWindow>();

export class CatalogError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly retryAfter?: string | null,
  ) {
    super(message);
    this.name = "CatalogError";
  }
}

export async function getCached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const cached = cache.get(key);
  if (cached && cached.expiresAt > now) return cached.value as T;

  const activeRequest = pending.get(key);
  if (activeRequest) return activeRequest as Promise<T>;

  const request = load()
    .then((value) => {
      for (const [cacheKey, entry] of cache) {
        if (entry.expiresAt <= Date.now()) cache.delete(cacheKey);
      }
      while (cache.size >= 500) {
        const oldest = cache.keys().next().value;
        if (oldest === undefined) break;
        cache.delete(oldest);
      }
      cache.set(key, { expiresAt: Date.now() + ttlMs, value });
      return value;
    })
    .finally(() => pending.delete(key));
  pending.set(key, request);
  return request;
}

export function allowCatalogRequest(key: string, limit: number, intervalMs = 60_000) {
  const now = Date.now();
  if (rateWindows.size > 1000) {
    for (const [windowKey, entry] of rateWindows) {
      if (now - entry.startedAt >= intervalMs) rateWindows.delete(windowKey);
    }
  }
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

export async function fetchCatalogJson<T>(url: URL | string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      signal: init?.signal ?? AbortSignal.timeout(8_000),
    });
  } catch {
    throw new CatalogError("The catalogue provider could not be reached. Please try again.", 502);
  }
  if (response.status === 429) {
    throw new CatalogError(
      "The catalogue provider is rate limited. Please wait and try again.",
      429,
      response.headers.get("retry-after"),
    );
  }
  if (response.status === 401) {
    throw new CatalogError("The catalogue provider rejected its credentials.", 401);
  }
  if (!response.ok) {
    throw new CatalogError("The catalogue provider is temporarily unavailable.", 502);
  }
  try {
    return await response.json() as T;
  } catch {
    throw new CatalogError("The catalogue provider returned an invalid response.", 502);
  }
}

export function safeHttpsUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export function plainCatalogText(value: unknown, maxLength: number) {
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
