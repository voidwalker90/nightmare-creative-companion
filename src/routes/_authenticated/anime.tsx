import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink, LoaderCircle, Search, Tv } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fetchAnimeCatalog } from "@/lib/catalog-client";

export const Route = createFileRoute("/_authenticated/anime")({
  head: () => ({ meta: [{ title: "Anime Center — NIGHTMARE ∞" }] }),
  component: AnimeCenterPage,
});

function AnimeCenterPage() {
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");
  const { data, error, isLoading, isFetching } = useQuery({
    queryKey: ["anime-catalog", search],
    queryFn: () => fetchAnimeCatalog(search),
    staleTime: 15 * 60_000,
    gcTime: 60 * 60_000,
    retry: 1,
  });

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearch(input.trim());
  }

  return (
    <div className="neon-scrollbar flex-1 overflow-y-auto p-5 sm:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[10px] uppercase tracking-[0.22em] text-neon">Live anime metadata</p>
            <h1 className="mt-1 font-display text-2xl font-bold">Anime Center</h1>
            <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
              Search real titles, seasons, episode counts, and available official viewing links.
            </p>
          </div>
          <form onSubmit={submit} className="flex w-full gap-2 sm:max-w-md">
            <label className="sr-only" htmlFor="anime-search">Search anime</label>
            <Input
              id="anime-search"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Search anime titles"
              maxLength={100}
            />
            <Button type="submit" disabled={isFetching}>
              {isFetching ? <LoaderCircle className="size-4 animate-spin" /> : <Search className="size-4" />}
              Search
            </Button>
          </form>
        </header>

        <section aria-live="polite">
          <div className="mb-3 flex items-center gap-2">
            <Tv className="size-4 text-violet" />
            <h2 className="font-display text-sm font-semibold">
              {search ? `Results for “${search}”` : "Popular anime"}
            </h2>
          </div>
          {isLoading ? (
            <LoadingState label="Loading anime metadata…" />
          ) : error ? (
            <ErrorState message={error.message} onRetry={() => void fetchAnimeCatalog(search)} />
          ) : !data?.results.length ? (
            <EmptyState message="No anime matched that search." />
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {data.results.map((anime) => (
                  <article key={anime.id} className="glass-panel flex min-w-0 gap-4 rounded-2xl p-4">
                    {anime.coverImage ? (
                      <img
                        src={anime.coverImage}
                        alt=""
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="h-44 w-28 shrink-0 rounded-lg bg-secondary object-cover"
                      />
                    ) : (
                      <div aria-hidden="true" className="flex h-44 w-28 shrink-0 items-center justify-center rounded-lg bg-secondary text-violet">
                        <Tv className="size-8" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <h3 className="line-clamp-2 font-semibold">{anime.title}</h3>
                      <p className="mt-1 text-[10px] text-muted-foreground">
                        {[anime.season, anime.seasonYear].filter(Boolean).join(" ")}
                        {anime.episodes ? ` · ${anime.episodes} episodes` : ""}
                        {anime.startDate ? ` · ${anime.startDate}` : ""}
                      </p>
                      <p className="mt-2 line-clamp-4 text-xs leading-5 text-muted-foreground">
                        {anime.description || "No description provided by the metadata source."}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {anime.genres.slice(0, 4).map((genre) => (
                          <span key={genre} className="rounded-full bg-secondary px-2 py-1 text-[9px]">
                            {genre}
                          </span>
                        ))}
                        {anime.score !== null && (
                          <span className="rounded-full border border-border px-2 py-1 text-[9px]">
                            AniList {anime.score}%
                          </span>
                        )}
                      </div>
                      <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1">
                        {anime.pageUrl && (
                          <a
                            href={anime.pageUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[10px] text-neon hover:underline"
                          >
                            Details <ExternalLink className="size-3" />
                          </a>
                        )}
                        {anime.providers.map((provider) => (
                          <a
                            key={`${anime.id}-${provider.url}`}
                            href={provider.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[10px] text-violet hover:underline"
                          >
                            {provider.name} <ExternalLink className="size-3" />
                          </a>
                        ))}
                      </div>
                      {anime.streamingEpisodes.length > 0 && (
                        <details className="mt-3 text-[10px]">
                          <summary className="cursor-pointer text-muted-foreground">
                            Episodes with viewing links ({anime.streamingEpisodes.length})
                          </summary>
                          <ul className="mt-2 space-y-1">
                            {anime.streamingEpisodes.slice(0, 4).map((episode) => (
                              <li key={episode.url}>
                                <a
                                  href={episode.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-neon hover:underline"
                                >
                                  {episode.title}{episode.site ? ` · ${episode.site}` : ""}
                                </a>
                              </li>
                            ))}
                          </ul>
                        </details>
                      )}
                    </div>
                  </article>
                ))}
              </div>
              <p className="mt-4 text-center text-[10px] text-muted-foreground">{data.attribution}</p>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

function LoadingState({ label }: { label: string }) {
  return (
    <div className="glass-panel flex min-h-48 items-center justify-center gap-2 rounded-2xl text-sm text-muted-foreground">
      <LoaderCircle className="size-4 animate-spin text-neon" /> {label}
    </div>
  );
}

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="glass-panel flex flex-col items-center gap-3 rounded-2xl p-8 text-center">
      <p className="text-sm text-muted-foreground">{message}</p>
      <Button variant="outline" onClick={onRetry}>Retry</Button>
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="glass-panel rounded-2xl p-10 text-center text-sm text-muted-foreground">
      {message}
    </div>
  );
}
