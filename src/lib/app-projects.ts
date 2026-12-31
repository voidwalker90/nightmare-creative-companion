import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import type { DocumentRow } from "@/lib/documents";
import { deleteDocument, uploadDocument } from "@/lib/documents";

export const appProjectMime = "application/vnd.nightmare.app+json";

const appHtmlSchema = z.string()
  .min(100)
  .max(80_000)
  .refine((html) => /<html[\s>]/i.test(html), "App source must be a complete HTML document.")
  .refine((html) => /<script[\s>]/i.test(html), "App source must include working application logic.")
  .refine((html) => !/<(?:iframe|object|embed)\b/i.test(html), "Embedded frames and plugins are not allowed in app previews.")
  .refine((html) => !/<script\b[^>]*\bsrc\s*=/i.test(html), "App previews cannot load external scripts.")
  .refine((html) => !/\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon)\s*\(/i.test(html), "Network requests are disabled in private app previews.");

export const savedAppProjectSchema = z.object({
  version: z.literal(1),
  title: z.string().trim().min(1).max(100),
  summary: z.string().trim().min(1).max(500),
  html: appHtmlSchema,
  updatedAt: z.string().datetime(),
});

export type SavedAppProject = z.infer<typeof savedAppProjectSchema>;

export function parseSavedAppProject(document: DocumentRow): SavedAppProject {
  if (document.mime_type !== appProjectMime) throw new Error("This document is not an app project.");
  return savedAppProjectSchema.parse(JSON.parse(document.extracted_text));
}

export async function saveAppProject(
  project: SavedAppProject,
  existing?: DocumentRow,
): Promise<DocumentRow> {
  const validated = savedAppProjectSchema.parse(project);
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!user) throw new Error("Sign in to save app projects.");

  const json = JSON.stringify(validated);
  const slug = validated.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "app";
  const file = new File([json], `${slug}.nightmare-app.json`, { type: "application/json" });
  if (!existing) return uploadDocument(file, json, appProjectMime);
  if (existing.user_id !== user.id || existing.mime_type !== appProjectMime) {
    throw new Error("This app project cannot be updated from your account.");
  }

  const path = `${user.id}/${crypto.randomUUID()}-${file.name}`;
  const { error: uploadError } = await supabase.storage
    .from("documents")
    .upload(path, file, { contentType: "application/json" });
  if (uploadError) throw uploadError;
  const { data, error } = await supabase
    .from("documents")
    .update({
      storage_path: path,
      name: file.name,
      mime_type: appProjectMime,
      size_bytes: file.size,
      extracted_text: json,
    })
    .eq("id", existing.id)
    .eq("user_id", user.id)
    .select()
    .single();
  if (error) {
    const { error: cleanupError } = await supabase.storage.from("documents").remove([path]);
    if (cleanupError) console.error("[NIGHTMARE App Creator] Could not clean up an unsaved file.", cleanupError);
    throw error;
  }
  const { error: oldFileError } = await supabase.storage.from("documents").remove([existing.storage_path]);
  if (oldFileError) console.error("[NIGHTMARE App Creator] Saved the project but could not remove its old file.", oldFileError);
  return data;
}

export async function deleteAppProject(document: DocumentRow) {
  if (document.mime_type !== appProjectMime) throw new Error("This document is not an app project.");
  await deleteDocument(document);
}
