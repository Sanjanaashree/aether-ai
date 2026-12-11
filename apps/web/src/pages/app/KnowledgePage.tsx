import React, { useEffect, useState } from "react";
import { BookOpen, Search, Sparkles } from "lucide-react";
import { apiRequest } from "../../lib/api";
import { MarkdownRenderer } from "../../components/ui/MarkdownRenderer";
import { Badge, Button, Card } from "../../components/ui/Primitives";

interface KnowledgeFile {
  id: string;
  filename: string;
  mimeType: string;
  extractedText?: string | null;
  summary?: string | null;
  createdAt: string;
}

export function KnowledgePage() {
  const [files, setFiles] = useState<KnowledgeFile[]>([]);
  const [q, setQ] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [err, setErr] = useState("");

  async function load() {
    const res = await apiRequest<{ files: KnowledgeFile[] }>("/api/files");
    setFiles(res.files);
  }

  useEffect(() => {
    load().catch(() => null);
  }, []);

  async function summarize(id: string) {
    setErr("");
    setBusyId(id);
    try {
      await apiRequest(`/api/files/${id}/summarize`, { method: "POST" });
      await load();
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Summarization failed.");
    } finally {
      setBusyId(null);
    }
  }

  const filtered = files.filter(
    (f) =>
      f.filename.toLowerCase().includes(q.toLowerCase()) ||
      (f.extractedText || "").toLowerCase().includes(q.toLowerCase()) ||
      (f.summary || "").toLowerCase().includes(q.toLowerCase())
  );

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <BookOpen className="h-6 w-6 text-violet-400" /> Knowledge Base
        </h1>
        <p className="text-xs text-zinc-400">
          Search extracted document content and generate AI summaries across your files.
        </p>
      </div>

      <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#0e1018] px-3 py-2">
        <Search className="h-4 w-4 text-zinc-500" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search uploaded documents and summaries..."
          className="w-full bg-transparent text-sm text-white placeholder-zinc-500 focus:outline-none"
        />
      </div>

      {err && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
          {err}
        </div>
      )}

      <div className="space-y-3">
        {filtered.length === 0 ? (
          <Card>
            <p className="py-8 text-center text-xs text-zinc-500">
              No matching documents found. Upload text or code documents in File Library first.
            </p>
          </Card>
        ) : (
          filtered.map((f) => (
            <Card key={f.id} className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-white text-sm">{f.filename}</span>
                  <Badge>{f.mimeType}</Badge>
                </div>
                {f.extractedText && (
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busyId === f.id}
                    onClick={() => summarize(f.id)}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {busyId === f.id ? "Summarizing..." : f.summary ? "Re-summarize" : "Summarize"}
                  </Button>
                )}
              </div>
              {f.summary && (
                <div className="rounded-xl border border-violet-500/20 bg-violet-500/5 p-3 text-xs">
                  <MarkdownRenderer content={f.summary} />
                </div>
              )}
              {!f.summary && f.extractedText && (
                <p className="text-xs text-zinc-400 line-clamp-3">{f.extractedText}</p>
              )}
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
