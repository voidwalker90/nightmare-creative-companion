import { authenticateAIRequest } from "@/lib/ai.server";
import { allowCatalogRequest, CatalogError } from "@/lib/catalog-cache.server";

export async function runCatalogRequest(
  request: Request,
  endpoint: string,
  limitPerMinute: number,
  action: (params: URLSearchParams) => Promise<unknown>,
) {
  let userId: string;
  try {
    ({ userId } = await authenticateAIRequest(request));
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Sign in to use this catalogue." },
      { status: 401 },
    );
  }

  const limit = allowCatalogRequest(`${endpoint}:${userId}`, limitPerMinute);
  if (!limit.allowed) {
    return Response.json(
      { error: "Too many catalogue requests. Wait briefly, then try again." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }

  try {
    const data = await action(new URL(request.url).searchParams);
    return Response.json(data, {
      headers: { "Cache-Control": "private, max-age=300, stale-while-revalidate=600" },
    });
  } catch (error) {
    const failure = error instanceof CatalogError
      ? error
      : new CatalogError("The catalogue provider could not complete this request.", 502);
    console.error(`[NIGHTMARE ${endpoint}] Catalog request failed.`, failure.message);
    return Response.json(
      { error: failure.message },
      {
        status: failure.status,
        ...(failure.retryAfter ? { headers: { "Retry-After": failure.retryAfter } } : {}),
      },
    );
  }
}

export function catalogQuery(params: URLSearchParams, required = false) {
  const query = params.get("q")?.trim() ?? "";
  if (query.length > 100 || (required && query.length < 2)) {
    throw new CatalogError(
      required ? "Search using 2 to 100 characters." : "Search terms must be 100 characters or fewer.",
      400,
    );
  }
  return query;
}
