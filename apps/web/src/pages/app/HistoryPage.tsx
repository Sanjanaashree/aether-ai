import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bookmark, History, Search, Trash2 } from "lucide-react";
import { apiRequest } from "../../lib/api";
import { Badge, Card } from "../../components/ui/Primitives";

interface ConversationRow {
  id: string;
  title: string;
  provider: string;
  model: string;
  isSaved: boolean;
  updatedAt: string;
}

export function HistoryPage() {
  const [q, setQ] = useState("");
  const [savedOnly, setSavedOnly] = useState(false);
  const [items, setItems] = useState<ConversationRow[]>([]);

  async function load() {
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (savedOnly) params.set("saved", "true");
    const res = await apiRequest<{ conversations: ConversationRow[] }>(
      `/api/conversations?${params.toString()}`
    );
    setItems(res.conversations);
  }

  useEffect(() => {
    load().catch(() => null);
  }, [q, savedOnly]);

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <History className="h-6 w-6 text-violet-400" /> Conversation History
          </h1>
          <p className="text-xs text-zinc-400">
            Search, revisit, bookmark, or clean up saved AI threads.
          </p>
        </div>

        <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#0e1018] px-3 py-1.5 text-xs text-zinc-200 cursor-pointer">
          <input
            type="checkbox"
            checked={savedOnly}
            onChange={(e) => setSavedOnly(e.target.checked)}
            className="accent-violet-500"
          />
          Saved only
        </label>
      </div>

      <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#0e1018] px-3 py-2">
        <Search className="h-4 w-4 text-zinc-500" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search conversation titles and message contents..."
          className="w-full bg-transparent text-sm text-white placeholder-zinc-500 focus:outline-none"
        />
      </div>

      <Card>
        {items.length === 0 ? (
          <p className="py-10 text-center text-xs text-zinc-500">No conversations match your filter.</p>
        ) : (
          <div className="divide-y divide-white/8">
            {items.map((c) => (
              <div key={c.id} className="flex items-center justify-between py-3 text-xs">
                <Link to={`/chat?id=${c.id}`} className="min-w-0 flex-1 hover:text-violet-300">
                  <div className="truncate font-medium text-white flex items-center gap-2">
                    {c.isSaved && <Bookmark className="h-3.5 w-3.5 text-cyan-400" />}
                    {c.title}
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-zinc-400">
                    <Badge tone="violet">{c.provider}</Badge>
                    <span>{c.model}</span>
                  </div>
                </Link>
                <button
                  onClick={async () => {
                    await apiRequest(`/api/conversations/${c.id}`, { method: "DELETE" });
                    load();
                  }}
                  className="ml-4 text-zinc-500 hover:text-rose-400"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
