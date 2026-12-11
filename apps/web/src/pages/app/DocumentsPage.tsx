import React, { useEffect, useState } from "react";
import { Download, FileText } from "lucide-react";
import { apiRequest } from "../../lib/api";
import { MarkdownRenderer } from "../../components/ui/MarkdownRenderer";
import { Badge, Button, Card } from "../../components/ui/Primitives";

interface GeneratedDoc {
  id: string;
  sourceModule: string;
  title: string;
  filename: string;
  content: string;
  createdAt: string;
}

export function DocumentsPage() {
  const [docs, setDocs] = useState<GeneratedDoc[]>([]);
  const [active, setActive] = useState<GeneratedDoc | null>(null);

  useEffect(() => {
    apiRequest<{ documents: GeneratedDoc[] }>("/api/creative/documents")
      .then((res) => {
        setDocs(res.documents);
        if (res.documents[0]) setActive(res.documents[0]);
      })
      .catch(() => null);
  }, []);

  function downloadDoc(doc: GeneratedDoc) {
    const blob = new Blob([doc.content], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = doc.filename || "document.md";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <FileText className="h-6 w-6 text-cyan-400" /> Generated Documents
        </h1>
        <p className="text-xs text-zinc-400">
          Review and export documents generated across Creative Studio and agents.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="space-y-2 max-h-[540px] overflow-y-auto">
          {docs.length === 0 ? (
            <p className="text-xs text-zinc-500">No generated documents yet.</p>
          ) : (
            docs.map((d) => (
              <div
                key={d.id}
                onClick={() => setActive(d)}
                className={`cursor-pointer rounded-xl border p-3 text-xs ${
                  active?.id === d.id
                    ? "border-violet-500/40 bg-violet-500/10"
                    : "border-white/8 bg-white/5"
                }`}
              >
                <div className="font-medium text-white truncate">{d.title}</div>
                <div className="mt-1 flex items-center gap-2 text-zinc-400">
                  <Badge tone="violet">{d.sourceModule}</Badge>
                  <span>{d.filename}</span>
                </div>
              </div>
            ))
          )}
        </Card>

        <Card className="lg:col-span-2">
          {!active ? (
            <div className="py-16 text-center text-xs text-zinc-500">
              Select a document to preview or download.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-white/8 pb-3">
                <h2 className="text-base font-semibold text-white">{active.title}</h2>
                <Button size="sm" variant="secondary" onClick={() => downloadDoc(active)}>
                  <Download className="h-3.5 w-3.5" /> Export
                </Button>
              </div>
              <MarkdownRenderer content={active.content} />
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
