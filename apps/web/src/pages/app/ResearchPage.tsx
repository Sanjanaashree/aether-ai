import React, { useEffect, useState } from "react";
import { Download, ExternalLink, Microscope, Trash2 } from "lucide-react";
import { apiRequest } from "../../lib/api";
import { useAppStore } from "../../store/useAppStore";
import { MarkdownRenderer } from "../../components/ui/MarkdownRenderer";
import { Badge, Button, Card, ConfigBanner } from "../../components/ui/Primitives";

interface ResearchReport {
  id: string;
  question: string;
  summary: string;
  searchUsed: boolean;
  provider: string;
  model: string;
  citationsJson: Array<{ index: number; title: string; url: string; verified: boolean }>;
  createdAt: string;
}

export function ResearchPage() {
  const { selectedProvider, selectedModel } = useAppStore();
  const [status, setStatus] = useState<{
    searchConfigured: boolean;
    searchProvider: string;
    configurationMessage: string | null;
  } | null>(null);
  const [reports, setReports] = useState<ResearchReport[]>([]);
  const [active, setActive] = useState<ResearchReport | null>(null);
  const [question, setQuestion] = useState("");
  const [includeComparison, setIncludeComparison] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function loadData() {
    const [st, list] = await Promise.all([
      apiRequest<typeof status>("/api/research/status"),
      apiRequest<{ reports: ResearchReport[] }>("/api/research")
    ]);
    setStatus(st);
    setReports(list.reports);
    if (!active && list.reports[0]) setActive(list.reports[0]);
  }

  useEffect(() => {
    loadData().catch(() => null);
  }, []);

  async function handleRun(e: React.FormEvent) {
    e.preventDefault();
    if (!question.trim()) return;
    setError("");
    setLoading(true);
    try {
      const res = await apiRequest<{ report: ResearchReport }>("/api/research", {
        method: "POST",
        body: JSON.stringify({
          question: question.trim(),
          includeComparison,
          provider: selectedProvider,
          model: selectedModel
        })
      });
      setReports((prev) => [res.report, ...prev]);
      setActive(res.report);
      setQuestion("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Research run failed.");
    } finally {
      setLoading(false);
    }
  }

  function exportMarkdown(rep: ResearchReport) {
    const citationsMd = (rep.citationsJson || [])
      .map((c) => `- [${c.index}] [${c.title}](${c.url})`)
      .join("\n");
    const content = `# Research Report: ${rep.question}\n\nModel: ${rep.provider}/${rep.model}\nLive Web Search Used: ${rep.searchUsed}\n\n${rep.summary}\n\n## Citations\n${citationsMd || "None retrieved."}\n`;
    const blob = new Blob([content], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `aether-research-${rep.id}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function deleteReport(id: string) {
    await apiRequest(`/api/research/${id}`, { method: "DELETE" });
    setReports((prev) => prev.filter((r) => r.id !== id));
    if (active?.id === id) setActive(null);
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Microscope className="h-6 w-6 text-cyan-400" /> Research Lab
          </h1>
          <p className="text-xs text-zinc-400">
            Structured research plans, verified citations, and separated AI synthesis.
          </p>
        </div>
        <Badge tone={status?.searchConfigured ? "emerald" : "amber"}>
          Search: {status?.searchConfigured ? status.searchProvider : "Not configured"}
        </Badge>
      </div>

      {status && !status.searchConfigured && status.configurationMessage && (
        <ConfigBanner
          title="Web Search Provider Configuration Required"
          message={status.configurationMessage}
        />
      )}

      <Card glow>
        <form onSubmit={handleRun} className="space-y-3">
          <textarea
            rows={3}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Enter a research question (e.g., Compare PostgreSQL vs distributed SQL architectures for multi-tenant AI platforms)..."
            className="w-full rounded-xl border border-white/10 bg-[#07080d] p-3 text-sm text-white placeholder-zinc-500 focus:border-violet-500 focus:outline-none"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-xs text-zinc-300">
              <input
                type="checkbox"
                checked={includeComparison}
                onChange={(e) => setIncludeComparison(e.target.checked)}
                className="accent-violet-500"
              />
              Include comparison matrix
            </label>
            <Button type="submit" disabled={loading || !question.trim()}>
              {loading ? "Synthesizing Research..." : "Run Research Plan"}
            </Button>
          </div>
          {error && <p className="text-xs text-rose-400">{error}</p>}
        </form>
      </Card>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-1 space-y-2 max-h-[560px] overflow-y-auto">
          <h2 className="text-sm font-semibold text-white">Research History</h2>
          {reports.length === 0 ? (
            <p className="text-xs text-zinc-500">No research reports yet.</p>
          ) : (
            reports.map((r) => (
              <div
                key={r.id}
                onClick={() => setActive(r)}
                className={`cursor-pointer rounded-xl border p-3 text-xs transition-colors ${
                  active?.id === r.id
                    ? "border-violet-500/40 bg-violet-500/10"
                    : "border-white/8 bg-white/5 hover:border-white/20"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-medium text-zinc-100 line-clamp-2">{r.question}</span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteReport(r.id);
                    }}
                    className="text-zinc-500 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="mt-1.5 flex items-center gap-2 text-[11px] text-zinc-400">
                  <span>{r.model}</span>
                  <Badge tone={r.searchUsed ? "emerald" : "amber"}>
                    {r.searchUsed ? "Cited Web" : "Model Synthesis Only"}
                  </Badge>
                </div>
              </div>
            ))
          )}
        </Card>

        <Card className="lg:col-span-2">
          {!active ? (
            <div className="py-16 text-center text-xs text-zinc-500">
              Select or run a research report to inspect findings and citations.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/8 pb-3">
                <div>
                  <h2 className="text-base font-semibold text-white">{active.question}</h2>
                  <p className="mt-1 text-xs text-zinc-400">
                    Generated via {active.provider} / {active.model}
                  </p>
                </div>
                <Button variant="secondary" size="sm" onClick={() => exportMarkdown(active)}>
                  <Download className="h-3.5 w-3.5" /> Export MD
                </Button>
              </div>

              {active.citationsJson && active.citationsJson.length > 0 && (
                <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-3">
                  <div className="text-xs font-semibold text-cyan-300 mb-2">
                    Retrieved Citations
                  </div>
                  <div className="space-y-1">
                    {active.citationsJson.map((c) => (
                      <a
                        key={c.index}
                        href={c.url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-1.5 text-xs text-cyan-200 hover:underline"
                      >
                        <span>[{c.index}]</span>
                        <span className="truncate">{c.title}</span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                    ))}
                  </div>
                </div>
              )}

              <MarkdownRenderer content={active.summary} />
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
