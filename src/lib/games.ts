import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

export type GameProgress = Database["public"]["Tables"]["game_progress"]["Row"];
export type GameCategory = "Arcade" | "Puzzle" | "Reflex";

export const gameCatalog = [
  { slug: "neon-snake", title: "Neon Snake", category: "Arcade" as GameCategory, description: "Guide the signal, consume energy, and avoid your own trail.", accent: "text-neon" },
  { slug: "signal-match", title: "Signal Match", category: "Puzzle" as GameCategory, description: "Pair matching neural glyphs in as few moves as possible.", accent: "text-violet" },
  { slug: "reaction-core", title: "Reaction Core", category: "Reflex" as GameCategory, description: "Strike the core the instant it comes online.", accent: "text-success" },
] as const;

export type GameSlug = (typeof gameCatalog)[number]["slug"];

export function getGame(slug: string) {
  return gameCatalog.find((game) => game.slug === slug);
}

export async function listGameProgress(userId: string) {
  const { data, error } = await supabase.from("game_progress").select("*").eq("user_id", userId).order("last_played_at", { ascending: false, nullsFirst: false });
  if (error) throw error;
  return data;
}

export async function toggleGameFavorite(userId: string, gameSlug: string, favorite: boolean) {
  const { data: existing, error: readError } = await supabase.from("game_progress").select("id").eq("user_id", userId).eq("game_slug", gameSlug).maybeSingle();
  if (readError) throw readError;
  if (existing) {
    const { error } = await supabase.from("game_progress").update({ favorite }).eq("id", existing.id);
    if (error) throw error;
  } else {
    const { error } = await supabase.from("game_progress").insert({ user_id: userId, game_slug: gameSlug, favorite });
    if (error) throw error;
  }
}

export async function recordGamePlay(userId: string, gameSlug: string) {
  const { data: existing, error: readError } = await supabase.from("game_progress").select("id, plays").eq("user_id", userId).eq("game_slug", gameSlug).maybeSingle();
  if (readError) throw readError;
  const values = { last_played_at: new Date().toISOString(), plays: (existing?.plays ?? 0) + 1 };
  if (existing) {
    const { error } = await supabase.from("game_progress").update(values).eq("id", existing.id);
    if (error) throw error;
  } else {
    const { error } = await supabase.from("game_progress").insert({ user_id: userId, game_slug: gameSlug, ...values });
    if (error) throw error;
  }
}

export async function saveGameScore(userId: string, gameSlug: string, score: number) {
  const { data: existing, error: readError } = await supabase.from("game_progress").select("id, best_score").eq("user_id", userId).eq("game_slug", gameSlug).maybeSingle();
  if (readError) throw readError;
  if (!existing || score <= existing.best_score) return;
  const { error } = await supabase.from("game_progress").update({ best_score: Math.round(score) }).eq("id", existing.id);
  if (error) throw error;
}
