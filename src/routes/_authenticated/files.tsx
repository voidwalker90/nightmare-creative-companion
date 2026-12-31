import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, FileText, LoaderCircle, Search, Trash2, Upload } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import type { DocumentRow } from "@/lib/documents";
import { deleteDocument, extractDocumentText, uploadDocument } from "@/lib/documents";
import { cn } from "@/lib/utils";

type ManagedDocument = Pick<
  DocumentRow,
  "id" | "name" | "mime_type" | "size_bytes" | "storage_path" | "created_at"
>;

export const Route = createFileRoute("/_authenticated/files")({
  head: () => ({ meta: [{ title: "File Manager — NIGHTMARE ∞" }] }),
  component: FileManagerPage,
});

function FileManagerPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const [filter, setFilter] = useState("");
  const [busy, setBusy] = useState(false);
  const {
    data: documents = [],
    isLoading,
    error,
  } = useQuery({
    queryKey: ["private-documents", user?.id],
    enabled: Boolean(user),
    queryFn: async () => {
      const { data, error: queryError } = await supabase
        .from("documents")
        .select("id,name,mime_type,size_bytes,storage_path,created_at")
        .order("created_at", { ascending: false });
      if (queryError) throw queryError;
      return data;
    },
  });

  const visibleDocuments = useMemo(() => {
    const query = filter.trim().toLowerCase();
    return query
      ? documents.filter((document) => document.name.toLowerCase().includes(query))
      : documents;
  }, [documents, filter]);

  async function addFile(file?: File) {
    if (!file || busy) return;
    setBusy(true);
    try {
      const extractedText = await extractDocumentText(file);
      await uploadDocument(file, extractedText);
      await queryClient.invalidateQueries({ queryKey: ["private-documents", user?.id] });
      toast.success("Document uploaded to your private files.");
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : "The file could not be uploaded.");
    } finally {
      setBusy(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  async function downloadFile(file: ManagedDocument) {
    try {
      const { data, error: downloadError } = await supabase.storage
        .from("documents")
        .download(file.storage_path);
      if (downloadError) throw downloadError;
      const objectUrl = URL.createObjectURL(data);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = file.name;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : "The file could not be downloaded.");
    }
  }

  async function removeFile(file: ManagedDocument) {
    setBusy(true);
    try {
      await deleteDocument(file);
      await queryClient.invalidateQueries({ queryKey: ["private-documents", user?.id] });
      toast.success("File deleted.");
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : "The file could not be deleted.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="neon-scrollbar flex-1 overflow-y-auto p-5 sm:p-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[10px] uppercase tracking-[0.22em] text-neon">Private storage</p>
            <h1 className="mt-1 font-display text-2xl font-bold">File Manager</h1>
            <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
              Manage your private documents used by NIGHTMARE tools. Files are stored in your
              account’s existing protected storage.
            </p>
          </div>
          <Button onClick={() => fileInput.current?.click()} disabled={busy}>
            {busy ? <LoaderCircle className="size-4 animate-spin" /> : <Upload className="size-4" />}
            Upload document
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept=".pdf,.txt,.md,.csv,.json"
            className="sr-only"
            aria-label="Choose a document to upload"
            onChange={(event) => void addFile(event.target.files?.[0])}
          />
        </header>

        <section className="glass-panel rounded-2xl p-4 sm:p-6" aria-label="Private documents">
          <label className="mb-4 flex items-center gap-2 rounded-lg border border-input bg-background px-3">
            <Search className="size-4 text-muted-foreground" />
            <Input
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              placeholder="Search your files"
              aria-label="Search files"
              className="h-10 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
            />
          </label>

          {isLoading ? (
            <div className="flex justify-center py-12">
              <LoaderCircle className="size-5 animate-spin text-neon" />
            </div>
          ) : error ? (
            <p role="alert" className="py-8 text-center text-sm text-destructive">
              Your files could not be loaded. {error.message}
            </p>
          ) : visibleDocuments.length ? (
            <ul className="divide-y divide-border">
              {visibleDocuments.map((file) => (
                <li key={file.id} className="flex min-w-0 items-center gap-3 py-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-neon">
                    <FileText className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{file.name}</p>
                    <p className="text-[10px] text-muted-foreground">
                      {formatBytes(file.size_bytes)} · {new Date(file.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Download ${file.name}`}
                    onClick={() => void downloadFile(file)}
                  >
                    <Download className="size-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Delete ${file.name}`}
                    disabled={busy}
                    onClick={() => void removeFile(file)}
                    className={cn("text-muted-foreground hover:text-destructive")}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="py-12 text-center">
              <FileText className="mx-auto size-8 text-muted-foreground" />
              <p className="mt-3 text-sm font-medium">
                {filter ? "No files match your search." : "No private documents yet."}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Upload a PDF, TXT, Markdown, CSV, or JSON file up to 10 MB.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
