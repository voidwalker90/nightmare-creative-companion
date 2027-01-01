import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Gamepad2, Heart, RotateCcw, Search, Trophy } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  filterGameCatalog,
  funnySchoolSource,
  gameCatalog,
  listGameProgress,
  recordGamePlay,
  saveGameScore,
  toggleGameFavorite,
  type GameFilter,
  type GameSlug,
} from "@/lib/games";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/games")({
  head: () => ({ meta: [{ title: "Games — NIGHTMARE ∞" }] }),
  component: GamesPage,
});

function GamesPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [category, setCategory] = useState<GameFilter>("All");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<GameSlug | null>(null);
  const [funnySchoolSelected, setFunnySchoolSelected] = useState(false);
  const { data: progress = [], isLoading } = useQuery({
    queryKey: ["game-progress", user?.id],
    enabled: Boolean(user),
    queryFn: () => listGameProgress(user!.id),
  });
  const progressFor = (slug: string) => progress.find((item) => item.game_slug === slug);
  const refresh = useCallback(
    () => queryClient.invalidateQueries({ queryKey: ["game-progress", user?.id] }),
    [queryClient, user?.id],
  );
  const games = filterGameCatalog(
    search,
    category,
    (slug) => Boolean(progressFor(slug)?.favorite),
  );
  const searchMatchesFunnySchool =
    !search.trim() ||
    `${funnySchoolSource.name} ${funnySchoolSource.description} games arcade puzzle action`.toLowerCase().includes(search.trim().toLowerCase());
  const showFunnySchool =
    (category === "All" || category === "Funny School") && searchMatchesFunnySchool;
  const recentlyPlayed = [...progress].filter((item) => item.last_played_at).slice(0, 3);

  async function launch(slug: GameSlug) {
    if (!user) return;
    try {
      await recordGamePlay(user.id, slug);
      await refresh();
      setSelected(slug);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Game progress could not be saved.");
    }
  }

  async function favorite(slug: GameSlug) {
    if (!user) return;
    try {
      await toggleGameFavorite(user.id, slug, !progressFor(slug)?.favorite);
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Favorite could not be updated.");
    }
  }

  const score = useCallback(
    async (slug: GameSlug, value: number) => {
      if (!user) return;
      try {
        await saveGameScore(user.id, slug, value);
        await refresh();
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Your score could not be saved.");
      }
    },
    [user, refresh],
  );

  const handleScore = useCallback(
    (value: number) => {
      if (selected) void score(selected, value);
    },
    [score, selected],
  );

  if (funnySchoolSelected) {
    return (
      <div className="neon-scrollbar flex-1 overflow-y-auto p-5 sm:p-8">
        <div className="mx-auto max-w-4xl">
          <Button
            variant="ghost"
            onClick={() => setFunnySchoolSelected(false)}
            className="mb-5"
          >
            <ArrowLeft className="size-4" /> Back to games
          </Button>
          <section className="glass-panel rounded-2xl p-6 sm:p-8">
            <p className="text-[10px] uppercase tracking-[0.2em] text-neon">
              {funnySchoolSource.category}
            </p>
            <h1 className="mt-2 font-display text-2xl font-bold">{funnySchoolSource.name}</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
              {funnySchoolSource.description} Embedded launch is not enabled because this
              environment could not verify the source site&apos;s framing permissions.
            </p>
            <Button asChild className="mt-6">
              <a href={funnySchoolSource.url}>Open Funny School in this tab</a>
            </Button>
            <p className="mt-3 text-xs text-muted-foreground">
              Use your browser&apos;s Back button to return to NIGHTMARE Games.
            </p>
          </section>
        </div>
      </div>
    );
  }

  if (selected) {
    const game = gameCatalog.find((item) => item.slug === selected);
    if (!game) return null;
    return (
      <div className="neon-scrollbar flex-1 overflow-y-auto p-5 sm:p-8">
        <div className="mx-auto max-w-4xl">
          <Button variant="ghost" onClick={() => setSelected(null)} className="mb-5">
            <ArrowLeft className="size-4" /> All games
          </Button>
          <div className="glass-panel rounded-2xl p-5 sm:p-8">
            <div className="mb-7 flex items-start justify-between gap-4">
              <div>
                <p className="text-[10px] uppercase tracking-[0.2em] text-neon">{game.category}</p>
                <h1 className="mt-1 font-display text-2xl font-bold">{game.title}</h1>
                <p className="mt-2 text-sm text-muted-foreground">{game.description}</p>
              </div>
              <p className="flex items-center gap-1 text-xs text-muted-foreground">
                <Trophy className="size-4 text-neon" /> Best:{" "}
                {progressFor(selected)?.best_score ?? 0}
              </p>
            </div>
            {selected === "reaction-core" && <ReactionGame onScore={handleScore} />}
            {selected === "signal-match" && <SignalMatchGame onScore={handleScore} />}
            {selected === "neon-snake" && <SnakeGame onScore={handleScore} />}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="neon-scrollbar flex-1 overflow-y-auto p-5 sm:p-8">
      <div className="mx-auto max-w-6xl space-y-8">
        <div>
          <p className="text-[10px] uppercase tracking-[0.22em] text-neon">Entertainment grid</p>
          <h1 className="mt-1 font-display text-2xl font-bold">Playable games</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Your favorites, play history, and personal best scores are saved to your account.
          </p>
        </div>
        {recentlyPlayed.length > 0 && (
          <section>
            <h2 className="mb-3 font-display text-sm font-semibold">Recently played</h2>
            <div className="flex flex-wrap gap-2">
              {recentlyPlayed.map((item) => {
                const game = gameCatalog.find((entry) => entry.slug === item.game_slug);
                return game ? (
                  <Button
                    key={item.id}
                    variant="outline"
                    size="sm"
                    onClick={() => void launch(game.slug)}
                  >
                    {game.title} · {item.plays} plays
                  </Button>
                ) : null;
              })}
            </div>
          </section>
        )}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2">
          {(["All", "Favorites", "Arcade", "Puzzle", "Reflex", "Funny School"] as GameFilter[]).map((item) => (
            <Button
              key={item}
              size="sm"
              variant={category === item ? "default" : "outline"}
              onClick={() => setCategory(item)}
            >
              {item}
            </Button>
          ))}
          </div>
          <label className="flex w-full items-center gap-2 rounded-lg border border-input bg-background px-3 sm:max-w-xs">
            <Search className="size-4 shrink-0 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search games"
              aria-label="Search games"
              className="h-10 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
            />
          </label>
        </div>
        {isLoading && <p className="text-sm text-muted-foreground">Loading saved game progress…</p>}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {showFunnySchool && (
            <article className="glass-panel rounded-2xl border border-primary/20 p-5">
              <div className="flex size-11 items-center justify-center rounded-xl bg-background/70 text-neon">
                <Gamepad2 className="size-5" />
              </div>
              <p className="mt-5 text-[10px] uppercase tracking-[0.18em] text-neon">
                {funnySchoolSource.category}
              </p>
              <h2 className="mt-1 font-display text-lg font-semibold">{funnySchoolSource.name}</h2>
              <p className="mt-2 min-h-10 text-xs leading-5 text-muted-foreground">
                {funnySchoolSource.description}
              </p>
              <Button className="mt-4 w-full" onClick={() => setFunnySchoolSelected(true)}>
                View launch options
              </Button>
            </article>
          )}
          {games.map((game) => {
            const saved = progressFor(game.slug);
            return (
              <article key={game.slug} className="glass-panel rounded-2xl p-5">
                <div className="flex items-start justify-between">
                  <div
                    className={cn(
                      "flex size-11 items-center justify-center rounded-xl bg-background/70",
                      game.accent,
                    )}
                  >
                    <Gamepad2 className="size-5" />
                  </div>
                  <button
                    onClick={() => void favorite(game.slug)}
                    aria-label={
                      saved?.favorite
                        ? `Remove ${game.title} from favorites`
                        : `Add ${game.title} to favorites`
                    }
                    className={cn(
                      "rounded-full p-2 text-muted-foreground hover:text-primary",
                      saved?.favorite && "text-primary",
                    )}
                  >
                    <Heart className={cn("size-4", saved?.favorite && "fill-current")} />
                  </button>
                </div>
                <p className="mt-5 text-[10px] uppercase tracking-[0.18em] text-neon">
                  {game.category}
                </p>
                <h2 className="mt-1 font-display text-lg font-semibold">{game.title}</h2>
                <p className="mt-2 min-h-10 text-xs leading-5 text-muted-foreground">
                  {game.description}
                </p>
                <div className="mt-4 flex items-center justify-between text-[10px] text-muted-foreground">
                  <span>{saved?.plays ?? 0} plays</span>
                  <span>Best: {saved?.best_score ?? 0}</span>
                </div>
                <Button className="mt-4 w-full" onClick={() => void launch(game.slug)}>
                  Play now
                </Button>
              </article>
            );
          })}
        </div>
        {!games.length && !showFunnySchool && (
          <div className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
            No games in this category yet.
          </div>
        )}
      </div>
    </div>
  );
}

function ReactionGame({ onScore }: { onScore: (score: number) => void }) {
  const [state, setState] = useState<"idle" | "waiting" | "ready" | "result" | "early">("idle");
  const [reaction, setReaction] = useState<number | null>(null);
  const startedAt = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  function start() {
    if (timer.current) clearTimeout(timer.current);
    setReaction(null);
    setState("waiting");
    timer.current = setTimeout(
      () => {
        startedAt.current = performance.now();
        setState("ready");
      },
      900 + Math.random() * 2100,
    );
  }
  function clickCore() {
    if (state === "waiting") {
      if (timer.current) clearTimeout(timer.current);
      setState("early");
    } else if (state === "ready") {
      const result = Math.round(performance.now() - startedAt.current);
      setReaction(result);
      setState("result");
      onScore(Math.max(1, 1200 - result));
    } else if (state === "idle" || state === "early" || state === "result") start();
  }
  return (
    <div className="flex min-h-72 flex-col items-center justify-center rounded-2xl border border-border bg-background/50 p-8 text-center">
      <button
        onClick={clickCore}
        className={cn(
          "size-32 rounded-full border-4 font-display text-sm font-bold uppercase tracking-widest transition-all",
          state === "ready"
            ? "animate-neon-pulse border-success bg-success/20 text-success shadow-[0_0_45px_color-mix(in_oklab,var(--success)_45%,transparent)]"
            : "border-primary/40 bg-primary/10 text-neon hover:bg-primary/20",
        )}
      >
        {state === "ready" ? "Strike!" : state === "waiting" ? "Wait…" : "Core"}
      </button>
      <p className="mt-5 text-sm text-muted-foreground">
        {reaction !== null
          ? `Reaction time: ${reaction} ms`
          : state === "early"
            ? "Too soon! Click to try again."
            : state === "idle"
              ? "Click the core to begin, then strike when it turns green."
              : "Wait for the core to activate…"}
      </p>
      <Button variant="outline" className="mt-4" onClick={start}>
        <RotateCcw className="size-4" /> {state === "idle" ? "Start test" : "Try again"}
      </Button>
    </div>
  );
}

const glyphs = ["☾", "✦", "⌘", "◈", "∞", "⚡"];
function SignalMatchGame({ onScore }: { onScore: (score: number) => void }) {
  const [deck, setDeck] = useState(() => makeDeck());
  const [selected, setSelected] = useState<number[]>([]);
  const [matched, setMatched] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const complete = matched.length === deck.length;
  const onScoreRef = useRef(onScore);
  useEffect(() => {
    onScoreRef.current = onScore;
  }, [onScore]);
  useEffect(() => {
    if (complete && moves > 0) onScoreRef.current(Math.max(1, 1000 - moves));
  }, [complete, moves]);
  useEffect(
    () => () => {
      if (timeout.current) clearTimeout(timeout.current);
    },
    [],
  );
  function pick(index: number) {
    if (selected.length >= 2 || selected.includes(index) || matched.includes(index)) return;
    const next = [...selected, index];
    setSelected(next);
    if (next.length === 2) {
      setMoves((value) => value + 1);
      if (deck[next[0]!] === deck[next[1]!]) {
        setMatched((value) => [...value, ...next]);
        setSelected([]);
      } else timeout.current = setTimeout(() => setSelected([]), 700);
    }
  }
  function reset() {
    if (timeout.current) clearTimeout(timeout.current);
    setDeck(makeDeck());
    setSelected([]);
    setMatched([]);
    setMoves(0);
  }
  return (
    <div className="mx-auto max-w-xl">
      <div className="mb-4 flex items-center justify-between text-sm">
        <span>Moves: {moves}</span>
        <span>
          Pairs: {matched.length / 2}/{glyphs.length}
        </span>
        <Button variant="outline" size="sm" onClick={reset}>
          <RotateCcw className="size-4" /> Restart
        </Button>
      </div>
      <div className="grid grid-cols-4 gap-3">
        {deck.map((glyph, index) => (
          <button
            key={index}
            onClick={() => pick(index)}
            aria-label={`Signal card ${index + 1}`}
            className={cn(
              "aspect-square rounded-xl border font-display text-2xl transition-colors",
              selected.includes(index) || matched.includes(index)
                ? "border-primary/50 bg-primary/10 text-neon"
                : "border-border bg-background/70 text-transparent hover:border-primary/40",
            )}
          >
            {selected.includes(index) || matched.includes(index) ? glyph : "?"}
          </button>
        ))}
      </div>
      {complete && (
        <p className="mt-5 text-center font-display text-success">
          Signal synchronized in {moves} moves!
        </p>
      )}
    </div>
  );
}
function makeDeck() {
  return [...glyphs, ...glyphs].sort(() => Math.random() - 0.5);
}

type Point = { x: number; y: number };
const gridSize = 14;
function SnakeGame({ onScore }: { onScore: (score: number) => void }) {
  const [snake, setSnake] = useState<Point[]>([
    { x: 5, y: 7 },
    { x: 4, y: 7 },
    { x: 3, y: 7 },
  ]);
  const [food, setFood] = useState<Point>({ x: 9, y: 7 });
  const [direction, setDirection] = useState<Point>({ x: 1, y: 0 });
  const [playing, setPlaying] = useState(false);
  const [score, setScore] = useState(0);
  const snakeRef = useRef(snake);
  const directionRef = useRef(direction);
  const foodRef = useRef(food);
  const playingRef = useRef(playing);
  useEffect(() => {
    snakeRef.current = snake;
  }, [snake]);
  useEffect(() => {
    directionRef.current = direction;
  }, [direction]);
  useEffect(() => {
    foodRef.current = food;
  }, [food]);
  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const next =
        event.key === "ArrowUp" || event.key === "w"
          ? { x: 0, y: -1 }
          : event.key === "ArrowDown" || event.key === "s"
            ? { x: 0, y: 1 }
            : event.key === "ArrowLeft" || event.key === "a"
              ? { x: -1, y: 0 }
              : event.key === "ArrowRight" || event.key === "d"
                ? { x: 1, y: 0 }
                : null;
      if (!next || (next.x === -directionRef.current.x && next.y === -directionRef.current.y))
        return;
      directionRef.current = next;
      setDirection(next);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    if (!playing) return;
    const interval = setInterval(() => {
      if (!playingRef.current) return;
      const current = snakeRef.current;
      const vector = directionRef.current;
      const head = { x: current[0]!.x + vector.x, y: current[0]!.y + vector.y };
      const eating = head.x === foodRef.current.x && head.y === foodRef.current.y;
      const body = eating ? current : current.slice(0, -1);
      if (
        head.x < 0 ||
        head.y < 0 ||
        head.x >= gridSize ||
        head.y >= gridSize ||
        body.some((point) => point.x === head.x && point.y === head.y)
      ) {
        playingRef.current = false;
        setPlaying(false);
        onScore(score);
        return;
      }
      const nextSnake = [head, ...(eating ? current : current.slice(0, -1))];
      snakeRef.current = nextSnake;
      setSnake(nextSnake);
      if (eating) {
        const nextScore = score + 1;
        setScore(nextScore);
        onScore(nextScore);
        const available: Point[] = [];
        for (let y = 0; y < gridSize; y++)
          for (let x = 0; x < gridSize; x++)
            if (!nextSnake.some((point) => point.x === x && point.y === y))
              available.push({ x, y });
        const nextFood = available[Math.floor(Math.random() * available.length)];
        if (nextFood) {
          foodRef.current = nextFood;
          setFood(nextFood);
        }
      }
    }, 150);
    return () => clearInterval(interval);
  }, [playing, score, onScore]);
  function start() {
    const initial = [
      { x: 5, y: 7 },
      { x: 4, y: 7 },
      { x: 3, y: 7 },
    ];
    snakeRef.current = initial;
    setSnake(initial);
    directionRef.current = { x: 1, y: 0 };
    setDirection({ x: 1, y: 0 });
    foodRef.current = { x: 9, y: 7 };
    setFood({ x: 9, y: 7 });
    setScore(0);
    playingRef.current = true;
    setPlaying(true);
  }
  const body = new Set(snake.map((point) => `${point.x},${point.y}`));
  return (
    <div className="mx-auto max-w-sm text-center">
      <p className="mb-3 text-sm text-muted-foreground">Use arrow keys or WASD · Score: {score}</p>
      <div
        className="mx-auto grid aspect-square w-full gap-0.5 rounded-xl border border-border bg-background p-2"
        style={{ gridTemplateColumns: `repeat(${gridSize}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: gridSize * gridSize }, (_, index) => {
          const x = index % gridSize;
          const y = Math.floor(index / gridSize);
          const isHead = snake[0]?.x === x && snake[0]?.y === y;
          return (
            <div
              key={index}
              className={cn(
                "aspect-square rounded-[2px]",
                isHead
                  ? "bg-success"
                  : body.has(`${x},${y}`)
                    ? "bg-primary"
                    : food.x === x && food.y === y
                      ? "bg-neon shadow-[0_0_8px_var(--primary)]"
                      : "bg-secondary/50",
              )}
            />
          );
        })}
      </div>
      <Button className="mt-4" onClick={start}>
        <RotateCcw className="size-4" />
        {playing ? "Restart" : "Start snake"}
      </Button>
      {!playing && score > 0 && (
        <p className="mt-2 text-xs text-muted-foreground">Signal ended. Final score: {score}</p>
      )}
    </div>
  );
}
