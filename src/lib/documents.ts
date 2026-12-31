import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

export type DocumentRow = Database["public"]["Tables"]["documents"]["Row"];

export async function extractDocumentText(file: File) {
  if (file.size > 10 * 1024 * 1024) throw new Error("Documents must be 10 MB or smaller.");
  if (file.type === "application/pdf") {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
    const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    const pages: string[] = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      pages.push(content.items.map((item) => ("str" in item ? item.str : "")).join(" "));
    }
    return pages.join("\n\n").slice(0, 120_000);
  }
  if (!["text/plain", "text/markdown", "text/csv", "application/json"].includes(file.type)) {
    throw new Error("Use a PDF, TXT, MD, CSV, or JSON document.");
  }
  return (await file.text()).slice(0, 120_000);
}

export async function uploadDocument(file: File, extractedText: string, documentMimeType = file.type) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Sign in to upload documents.");
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
  const path = `${user.id}/${crypto.randomUUID()}-${safeName}`;
  const { error: uploadError } = await supabase.storage.from("documents").upload(path, file, { contentType: file.type });
  if (uploadError) throw uploadError;
  const { data, error } = await supabase.from("documents").insert({
    user_id: user.id,
    storage_path: path,
    name: file.name,
    mime_type: documentMimeType,
    size_bytes: file.size,
    extracted_text: extractedText,
  }).select().single();
  if (error) {
    await supabase.storage.from("documents").remove([path]);
    throw error;
  }
  return data;
}

export async function deleteDocument(document: Pick<DocumentRow, "id" | "storage_path">) {
  const { error: storageError } = await supabase.storage.from("documents").remove([document.storage_path]);
  if (storageError) throw storageError;
  const { error } = await supabase.from("documents").delete().eq("id", document.id);
  if (error) throw error;
}
