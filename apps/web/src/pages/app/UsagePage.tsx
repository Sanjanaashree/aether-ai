import React, { useEffect, useState } from "react";
import { BarChart3 } from "lucide-react";
import { apiRequest } from "../../lib/api";
import { Badge, Card } from "../../components/ui/Primitives";

export function UsagePage() {
  const [data, setData] = useState<{
    totalRequests: number;
    totalTokens: number;
    estimatedCostUsd: number;
    monthlyTokenLimit: number;
    tier: string;
    recent: Array<{
      id: string;
      provider: string;
      model: string;
      module: string;
      totalTokens: number;
      estimatedCost: number;
      latencyMs: number;
      success: boolean;
      createdAt: string;
    }>;
  } | null>(null);

  useEffect(() => {
    apiRequest<typeof data>("/api/usage").then(setData).catch(() => null);
  }, []);

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <BarChart3 className="h-6 w-6 text-cyan-400" /> Usage & Quotas
        </h1>
        <p className="text-xs text-zinc-400">Real-time request telemetry, tokens, and estimated API costs.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <Card>
          <div className="text-xs text-zinc-400">Plan Tier</div>
          <div className="mt-1 text-xl font-bold text-white">{data?.tier || "FREE"}</div>
        </Card>
        <Card>
          <div className="text-xs text-zinc-400">AI Requests</div>
          <div className="mt-1 text-xl font-bold text-white">{data?.totalRequests ?? 0}</div>
        </Card>
        <Card>
          <div className="text-xs text-zinc-400">Tokens Used</div>
          <div className="mt-1 text-xl font-bold text-white">
            {(data?.totalTokens ?? 0).toLocaleString()}
          </div>
        </Card>
        <Card>
          <div className="text-xs text-zinc-400">Estimated Cost</div>
          <div className="mt-1 text-xl font-bold text-cyan-300">
            ${(data?.estimatedCostUsd ?? 0).toFixed(5)}
          </div>
        </Card>
      </div>

      <Card>
        <h2 className="text-sm font-semibold text-white mb-3">Recent Gateway Calls</h2>
        <div className="space-y-2 text-xs">
          {(data?.recent || []).length === 0 ? (
            <p className="text-zinc-500">No model calls recorded yet.</p>
          ) : (
            data?.recent.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/5 px-3 py-2">
                <div className="flex items-center gap-2">
                  <Badge tone={r.success ? "emerald" : "rose"}>{r.success ? "OK" : "ERR"}</Badge>
                  <span className="font-medium text-white">{r.model}</span>
                  <span className="text-zinc-400">[{r.module}]</span>
                </div>
                <div className="flex items-center gap-3 text-zinc-400">
                  <span>{r.totalTokens} tokens</span>
                  <span>{r.latencyMs}ms</span>
                  <span className="text-cyan-300">${r.estimatedCost.toFixed(5)}</span>
                </div>
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );
}
