import React, { useEffect, useState } from "react";
import { Copy, Download, ImageIcon, Sparkles, Trash2 } from "lucide-react";
import { apiRequest } from "../../lib/api";
import { useAppStore } from "../../store/useAppStore";
import { MarkdownRenderer } from "../../components/ui/MarkdownRenderer";
import { Badge, Button, Card, ConfigBanner } from "../../components/ui/Primitives";

interface CreativeItem {
  id: string;
  category: string;
  title: string;
  prompt: string;
  content: string;
  imageUrl?: string | null;
  provider: string;
  model: string;
  createdAt: string;
}

const CATEGORIES = [
  { id: "article", label: "Article" },
  { id: "blog", label: "Blog Post" },
  { id: "email", label: "Email Draft" },
  { id: "brainstorm", label: "Brainstorming" },
  { id: "rewrite", label: "Rewrite" },
  { id: "summarize", label: "Summarize" },
  { id: "translate", label: "Translate" },
  { id: "social", label: "Social Media" },
  { id: "document", label: "Document" },
  { id: "presentation", label: "Presentation Outline" }
];

export function CreativePage() {
  const { selectedProvider, selectedModel } = useAppStore();
  const [imageCap, setImageCap] = useState<{
    configured: boolean;
    message: string;
  } | null>(null);
  const [items, setItems] = useState<CreativeItem[]>([]);
  const [active, setActive] = useState<CreativeItem | null>(null);
  const [mode, setMode] = useState<"text" | "image">("text");
  const [category, setCategory] = useState("article");
  const [title, setTitle] = useState("");
  const [prompt, setPrompt] = useState("");
  const [tone, setTone] = useState("Executive & Clear");
  const [targetLanguage, setTargetLanguage] = useState("Spanish");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([
      apiRequest<{ image: typeof imageCap }>("/api/creative/capabilities"),
      apiRequest<{ items: CreativeItem[] }>("/api/creative")
    ])
      .then(([cap, list]) => {
        setImageCap(cap.image);
        setItems(list.items);
        if (list.items[0]) setActive(list.items[0]);
      })
      .catch(() => null);
  }, []);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      if (mode === "image") {
        const res = await apiRequest<{ item: CreativeItem }>("/api/creative/image", {
          method: "POST",
          body: JSON.stringify({ title, prompt })
        });
        setItems((p) => [res.item, ...p]);
        setActive(res.item);
      } else {
        const res = await apiRequest<{ item: CreativeItem }>("/api/creative/generate", {
          method: "POST",
          body: JSON.stringify({
            category,
            title,
            prompt,
            tone,
            targetLanguage: category === "translate" ? targetLanguage : undefined,
            provider: selectedProvider,
            model: selectedModel
          })
        });
        setItems((p) => [res.item, ...p]);
        setActive(res.item);
      }
      setTitle("");
      setPrompt("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Generation failed.");
    } finally {
      setLoading(false);
    }
  }

  function downloadItem(item: CreativeItem) {
    const blob = new Blob([`# ${item.title}\n\n${item.content}`], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${item.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Sparkles className="h-6 w-6 text-violet-400" /> Creative Studio
          </h1>
          <p className="text-xs text-zinc-400">
            Multi-format content production, translation, outlines, and provider-backed imagery.
          </p>
        </div>

        <div className="flex rounded-xl border border-white/10 bg-[#0e1018] p-1">
          <button
            onClick={() => setMode("text")}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
              mode === "text" ? "bg-violet-600 text-white" : "text-zinc-400 hover:text-white"
            }`}
          >
            Writing & Docs
          </button>
          <button
            onClick={() => setMode("image")}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium flex items-center gap-1.5 ${
              mode === "image" ? "bg-violet-600 text-white" : "text-zinc-400 hover:text-white"
            }`}
          >
            <ImageIcon className="h-3.5 w-3.5" /> Image Studio
          </button>
        </div>
      </div>

      {mode === "image" && imageCap && !imageCap.configured && (
        <ConfigBanner title="Image Provider Not Configured" message={imageCap.message} />
      )}

      <Card glow>
        <form onSubmit={handleGenerate} className="space-y-3">
          <div className="grid gap-3 md:grid-cols-3">
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Asset title..."
              className="rounded-xl border border-white/10 bg-[#07080d] px-3 py-2 text-sm text-white placeholder-zinc-500 focus:border-violet-500 focus:outline-none"
            />
            {mode === "text" && (
              <>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="rounded-xl border border-white/10 bg-[#07080d] px-3 py-2 text-sm text-white focus:outline-none"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
                {category === "translate" ? (
                  <input
                    value={targetLanguage}
                    onChange={(e) => setTargetLanguage(e.target.value)}
                    placeholder="Target language (e.g. Japanese)"
                    className="rounded-xl border border-white/10 bg-[#07080d] px-3 py-2 text-sm text-white focus:outline-none"
                  />
                ) : (
                  <input
                    value={tone}
                    onChange={(e) => setTone(e.target.value)}
                    placeholder="Tone / style"
                    className="rounded-xl border border-white/10 bg-[#07080d] px-3 py-2 text-sm text-white focus:outline-none"
                  />
                )}
              </>
            )}
          </div>

          <textarea
            required
            rows={4}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={
              mode === "image"
                ? "Describe the visual scene, lighting, and composition..."
                : "Describe your topic, paste source text to rewrite/summarize/translate, or list key points..."
            }
            className="w-full rounded-xl border border-white/10 bg-[#07080d] p-3 text-sm text-white placeholder-zinc-500 focus:border-violet-500 focus:outline-none"
          />

          {error && <p className="text-xs text-rose-400">{error}</p>}

          <div className="flex justify-end">
            <Button
              type="submit"
              disabled={loading || (mode === "image" && !imageCap?.configured)}
            >
              {loading ? "Generating..." : mode === "image" ? "Generate Image" : "Generate Content"}
            </Button>
          </div>
        </form>
      </Card>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="space-y-2 max-h-[520px] overflow-y-auto">
          <h2 className="text-sm font-semibold text-white">Generated Library</h2>
          {items.length === 0 ? (
            <p className="text-xs text-zinc-500">No generated creative assets yet.</p>
          ) : (
            items.map((it) => (
              <div
                key={it.id}
                onClick={() => setActive(it)}
                className={`cursor-pointer rounded-xl border p-3 text-xs ${
                  active?.id === it.id
                    ? "border-violet-500/40 bg-violet-500/10"
                    : "border-white/8 bg-white/5 hover:border-white/20"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium text-white">{it.title}</span>
                  <button
                    onClick={async (e) => {
                      e.stopPropagation();
                      await apiRequest(`/api/creative/${it.id}`, { method: "DELETE" });
                      setItems((p) => p.filter((x) => x.id !== it.id));
                      if (active?.id === it.id) setActive(null);
                    }}
                    className="text-zinc-500 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <Badge tone="violet">{it.category}</Badge>
                  <span className="text-[11px] text-zinc-500">{it.model}</span>
                </div>
              </div>
            ))
          )}
        </Card>

        <Card className="lg:col-span-2">
          {!active ? (
            <div className="py-16 text-center text-xs text-zinc-500">
              Select a creative output from your library to inspect or export.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-white/8 pb-3">
                <div>
                  <h2 className="text-base font-semibold text-white">{active.title}</h2>
                  <p className="text-xs text-zinc-400">
                    {active.category} • {active.model}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => navigator.clipboard?.writeText(active.content)}
                  >
                    <Copy className="h-3.5 w-3.5" /> Copy
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => downloadItem(active)}>
                    <Download className="h-3.5 w-3.5" /> Export
                  </Button>
                </div>
              </div>

              {active.imageUrl && (
                <img
                  src={active.imageUrl}
                  alt={active.title}
                  className="max-h-96 rounded-xl border border-white/10 object-contain"
                />
              )}
              <MarkdownRenderer content={active.content} />
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
