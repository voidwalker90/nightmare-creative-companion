import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink, Film, LoaderCircle, Search } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  fetchMovieCatalog,
  fetchMovieProviders,
  type MovieProvidersResponse,
} from "@/lib/catalog-client";

export const Route = createFileRoute("/_authenticated/movies")({
  head: () => ({ meta: [{ title: "Movie Center — NIGHTMARE ∞" }] }),
  component: MovieCenterPage,
});

function MovieCenterPage() {
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");
  const [region, setRegion] = useState("US");
  const [providerMovieId, setProviderMovieId] = useState<number | null>(null);
  const movies = useQuery({
    queryKey: ["movie-catalog", search],
    queryFn: () => fetchMovieCatalog(search),
    staleTime: 15 * 60_000,
    gcTime: 60 * 60_000,
    retry: 1,
  });
  const providers = useQuery({
    queryKey: ["movie-providers", providerMovieId, region],
    queryFn: () => fetchMovieProviders(providerMovieId!, region),
    enabled: providerMovieId !== null,
    staleTime: 60 * 60_000,
    retry: 1,
  });

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProviderMovieId(null);
    setSearch(input.trim());
  }

  return (
    <div className="neon-scrollbar flex-1 overflow-y-auto p-5 sm:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[10px] uppercase tracking-[0.22em] text-neon">Live film metadata</p>
            <h1 className="mt-1 font-display text-2xl font-bold">Movie Center</h1>
            <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
              Search real movie details and check legal watch-provider listings by region. NIGHTMARE
              does not host or stream films.
            </p>
          </div>
          <form onSubmit={submit} className="flex w-full gap-2 sm:max-w-md">
            <label className="sr-only" htmlFor="movie-search">Search movies</label>
            <Input
              id="movie-search"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Search movie titles"
              maxLength={100}
            />
            <Button type="submit" disabled={movies.isFetching}>
              {movies.isFetching ? <LoaderCircle className="size-4 animate-spin" /> : <Search className="size-4" />}
              Search
            </Button>
          </form>
        </header>

        <section aria-live="polite">
          <div className="mb-3 flex items-center gap-2">
            <Film className="size-4 text-violet" />
            <h2 className="font-display text-sm font-semibold">
              {search ? `Results for “${search}”` : "Popular movies"}
            </h2>
          </div>
          {movies.isLoading ? (
            <div className="glass-panel flex min-h-48 items-center justify-center gap-2 rounded-2xl text-sm text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin text-neon" /> Loading movie metadata…
            </div>
          ) : movies.error ? (
            <div role="alert" className="glass-panel space-y-3 rounded-2xl p-6 text-center">
              <p className="text-sm text-muted-foreground">{movies.error.message}</p>
              {movies.error.message.includes("TMDB_API_READ_ACCESS_TOKEN") && (
                <p className="mx-auto max-w-2xl text-xs leading-5 text-muted-foreground">
                  Create a free TMDB account, request an API Read Access Token in account API settings,
                  then add it as the server-side Lovable Cloud secret named{" "}
                  <code>TMDB_API_READ_ACCESS_TOKEN</code>. Do not paste the token into the browser or
                  repository.
                </p>
              )}
              <Button variant="outline" onClick={() => void movies.refetch()}>Retry</Button>
            </div>
          ) : !movies.data?.results.length ? (
            <div className="glass-panel rounded-2xl p-10 text-center text-sm text-muted-foreground">
              No movies matched that search.
            </div>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {movies.data.results.map((movie) => (
                  <article key={movie.id} className="glass-panel flex min-w-0 gap-4 rounded-2xl p-4">
                    {movie.poster ? (
                      <img
                        src={movie.poster}
                        alt=""
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="h-44 w-28 shrink-0 rounded-lg bg-secondary object-cover"
                      />
                    ) : (
                      <div aria-hidden="true" className="flex h-44 w-28 shrink-0 items-center justify-center rounded-lg bg-secondary text-violet">
                        <Film className="size-8" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <h3 className="line-clamp-2 font-semibold">{movie.title}</h3>
                      <p className="mt-1 text-[10px] text-muted-foreground">
                        {movie.releaseDate || "Release date unavailable"}
                        {movie.score !== null ? ` · ${movie.score.toFixed(1)}/10` : ""}
                        {movie.voteCount ? ` (${movie.voteCount.toLocaleString()} ratings)` : ""}
                      </p>
                      <p className="mt-2 line-clamp-4 text-xs leading-5 text-muted-foreground">
                        {movie.description || "No description provided by the metadata source."}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {movie.genres.map((genre) => (
                          <span key={`${movie.id}-${genre}`} className="rounded-full bg-secondary px-2 py-1 text-[9px]">
                            {genre}
                          </span>
                        ))}
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setProviderMovieId((current) => current === movie.id ? null : movie.id)}
                          className="text-[10px] text-neon hover:underline"
                          aria-expanded={providerMovieId === movie.id}
                        >
                          {providerMovieId === movie.id ? "Hide providers" : "Where to watch"}
                        </button>
                        <a
                          href={`https://www.themoviedb.org/movie/${movie.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[10px] text-muted-foreground hover:text-foreground"
                        >
                          TMDB details <ExternalLink className="size-3" />
                        </a>
                      </div>
                      {providerMovieId === movie.id && (
                        <ProviderList
                          data={providers.data}
                          isLoading={providers.isLoading}
                          error={providers.error}
                          region={region}
                          onRegionChange={setRegion}
                          onRetry={() => void providers.refetch()}
                        />
                      )}
                    </div>
                  </article>
                ))}
              </div>
              <p className="mt-4 text-center text-[10px] text-muted-foreground">
                {movies.data.attribution} Streaming availability may vary by region and change over time.
              </p>
              <p className="text-center text-[10px] text-muted-foreground">
                Poster images are provided by TMDB and are not endorsed or certified by TMDB.
              </p>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

function ProviderList({
  data,
  isLoading,
  error,
  region,
  onRegionChange,
  onRetry,
}: {
  data: MovieProvidersResponse | undefined;
  isLoading: boolean;
  error: Error | null;
  region: string;
  onRegionChange: (region: string) => void;
  onRetry: () => void;
}) {
  return (
    <div className="mt-3 rounded-lg border border-border/70 bg-background/50 p-3">
      <label className="flex items-center gap-2 text-[10px] text-muted-foreground">
        Country
        <select
          aria-label="Streaming provider country"
          value={region}
          onChange={(event) => onRegionChange(event.target.value)}
          className="rounded border border-input bg-background px-2 py-1 text-foreground"
        >
          <option value="US">United States</option>
          <option value="CA">Canada</option>
          <option value="GB">United Kingdom</option>
          <option value="AU">Australia</option>
        </select>
      </label>
      {isLoading ? (
        <p className="mt-2 flex items-center gap-2 text-[10px] text-muted-foreground">
          <LoaderCircle className="size-3 animate-spin" /> Checking provider listings…
        </p>
      ) : error ? (
        <div role="alert" className="mt-2 flex items-center justify-between gap-2 text-[10px] text-destructive">
          <span>{error.message}</span><Button size="sm" variant="outline" onClick={onRetry}>Retry</Button>
        </div>
      ) : data?.providers.length ? (
        <>
          <ul className="mt-2 flex flex-wrap gap-2">
            {data.providers.map((provider) => (
              <li key={`${provider.id}-${provider.kind}`} className="flex items-center gap-1 rounded bg-secondary px-2 py-1 text-[10px]">
                {provider.logo && <img src={provider.logo} alt="" loading="lazy" className="size-4 object-contain" />}
                {provider.name} <span className="text-muted-foreground">({provider.kind})</span>
              </li>
            ))}
          </ul>
          {data.link && (
            <a href={data.link} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-[10px] text-neon hover:underline">
              Check TMDB’s provider page <ExternalLink className="size-3" />
            </a>
          )}
          <p className="mt-2 text-[9px] text-muted-foreground">{data.attribution}</p>
        </>
      ) : (
        <p className="mt-2 text-[10px] text-muted-foreground">
          No provider listing was returned for {region}.
        </p>
      )}
    </div>
  );
}
