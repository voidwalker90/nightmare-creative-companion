import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import type { DocumentRow } from "@/lib/documents";
import { uploadDocument, deleteDocument } from "@/lib/documents";

export const gameProjectMime = "application/vnd.nightmare.game+json";
export const savedGameSchema = z.object({
  version: z.literal(1),
  title: z.string().min(1).max(100),
  summary: z.string().min(1).max(500),
  dimension: z.enum(["2d", "3d"]),
  html: z
    .string()
    .min(100)
    .max(120_000)
    .refine((html) => /<html[\s>]/i.test(html), "Game source must be a complete HTML document.")
    .refine((html) => /<script[\s>]/i.test(html), "Game source must include playable logic."),
  published: z.boolean(),
  updatedAt: z.string(),
});
export type SavedGame = z.infer<typeof savedGameSchema>;

export function parseSavedGame(document: DocumentRow): SavedGame {
  return savedGameSchema.parse(JSON.parse(document.extracted_text));
}

export async function saveGameProject(
  project: SavedGame,
  existing?: DocumentRow,
): Promise<DocumentRow> {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!user) throw new Error("Sign in to save game projects.");
  const json = JSON.stringify(project);
  const fileName = `${
    project.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "game"
  }.nightmare.json`;
  const file = new File([json], fileName, { type: "application/json" });
  if (!existing) return uploadDocument(file, json, gameProjectMime);
  if (existing.user_id !== user.id || existing.mime_type !== gameProjectMime) {
    throw new Error("This game project cannot be updated from your account.");
  }

  const path = `${user.id}/${crypto.randomUUID()}-${fileName}`;
  const { error: uploadError } = await supabase.storage
    .from("documents")
    .upload(path, file, { contentType: "application/json" });
  if (uploadError) throw uploadError;
  const { data, error } = await supabase
    .from("documents")
    .update({
      storage_path: path,
      name: fileName,
      mime_type: gameProjectMime,
      size_bytes: file.size,
      extracted_text: json,
    })
    .eq("id", existing.id)
    .eq("user_id", user.id)
    .select()
    .single();
  if (error) {
    const { error: cleanupError } = await supabase.storage.from("documents").remove([path]);
    if (cleanupError)
      console.error("[NIGHTMARE] Failed to clean up an unsaved game file", cleanupError);
    throw error;
  }
  const { error: oldFileError } = await supabase.storage
    .from("documents")
    .remove([existing.storage_path]);
  if (oldFileError)
    console.error("[NIGHTMARE] Saved game, but could not remove its previous file", oldFileError);
  return data;
}

export async function deleteGameProject(document: DocumentRow) {
  if (document.mime_type !== gameProjectMime)
    throw new Error("This document is not a game project.");
  await deleteDocument(document);
}
