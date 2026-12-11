import React, { useEffect, useRef, useState } from "react";
import { Download, FolderOpen, Trash2, Upload } from "lucide-react";
import { apiRequest, apiUrl } from "../../lib/api";
import { Badge, Button, Card } from "../../components/ui/Primitives";

interface FileRecord {
  id: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export function FilesPage() {
  const [files, setFiles] = useState<FileRecord[]>([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);

  async function loadFiles() {
    const res = await apiRequest<{ files: FileRecord[] }>("/api/files");
    setFiles(res.files);
  }

  useEffect(() => {
    loadFiles().catch(() => null);
  }, []);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    setUploading(true);
    const form = new FormData();
    form.append("file", file);
    try {
      await apiRequest("/api/files/upload", { method: "POST", body: form });
      await loadFiles();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <FolderOpen className="h-6 w-6 text-cyan-400" /> File Library
          </h1>
          <p className="text-xs text-zinc-400">
            Validated documents and multimodal image assets attached to your workspace.
          </p>
        </div>

        <div>
          <input ref={inputRef} type="file" className="hidden" onChange={handleUpload} />
          <Button onClick={() => inputRef.current?.click()} disabled={uploading}>
            <Upload className="h-4 w-4" /> {uploading ? "Uploading..." : "Upload File"}
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
          {error}
        </div>
      )}

      <Card>
        {files.length === 0 ? (
          <p className="py-10 text-center text-xs text-zinc-500">
            No files uploaded yet. Supported types: text, JSON, code, PDF, and images.
          </p>
        ) : (
          <div className="divide-y divide-white/8">
            {files.map((f) => (
              <div key={f.id} className="flex items-center justify-between py-3 text-xs">
                <div className="min-w-0">
                  <div className="truncate font-medium text-white">{f.filename}</div>
                  <div className="mt-0.5 flex items-center gap-2 text-zinc-400">
                    <Badge>{f.mimeType}</Badge>
                    <span>{(f.sizeBytes / 1024).toFixed(1)} KB</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={apiUrl(`/api/files/${f.id}/download`)}
                    className="rounded-lg border border-white/10 p-2 text-zinc-300 hover:text-white"
                    title="Download"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </a>
                  <button
                    onClick={async () => {
                      await apiRequest(`/api/files/${f.id}`, { method: "DELETE" });
                      loadFiles();
                    }}
                    className="rounded-lg border border-white/10 p-2 text-zinc-400 hover:text-rose-400"
                    title="Delete"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
