import React, { useEffect, useState } from "react";
import { Cpu } from "lucide-react";
import { apiRequest } from "../../lib/api";
import { useAppStore } from "../../store/useAppStore";
import { Badge, Button, Card } from "../../components/ui/Primitives";

export function ModelsPage() {
  const { models, selectedModel, setSelectedModel, usage, loadGatewayData } = useAppStore();
  const [health, setHealth] = useState<
    Record<string, { configured: boolean; healthy: boolean; message: string }>
  >({});

  useEffect(() => {
    loadGatewayData();
    apiRequest<{ providers: typeof health }>("/api/gateway/health")
      .then((res) => setHealth(res.providers))
      .catch(() => null);
  }, [loadGatewayData]);

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <Cpu className="h-6 w-6 text-cyan-400" /> AI Model Gateway
        </h1>
        <p className="text-xs text-zinc-400">
          Centralized model capability registry, provider health checks, and cost telemetry.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {Object.entries(health).map(([slug, h]) => (
          <Card key={slug} glow={h.configured}>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold uppercase text-white">{slug}</h2>
              <Badge tone={h.healthy ? "emerald" : "amber"}>
                {h.healthy ? "Configured & Ready" : "API Key Required"}
              </Badge>
            </div>
            <p className="mt-2 text-xs text-zinc-400">{h.message}</p>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {models.map((m) => (
          <Card key={m.id} glow={selectedModel === m.id}>
            <div className="flex items-center justify-between">
              <Badge tone={m.provider === "gemini" ? "cyan" : "violet"}>
                {m.provider.toUpperCase()}
              </Badge>
              <Badge tone={m.configured ? "emerald" : "amber"}>
                {m.configured ? "Available" : "Unconfigured"}
              </Badge>
            </div>
            <h3 className="mt-3 text-base font-semibold text-white">{m.displayName}</h3>
            <p className="mt-1 text-xs text-zinc-400">{m.description}</p>
            <div className="mt-3 space-y-1 text-[11px] text-zinc-400">
              <div>Context: {m.contextWindow.toLocaleString()} tokens</div>
              <div>
                Pricing: ${m.inputCostPer1M}/1M in • ${m.outputCostPer1M}/1M out
              </div>
              <div>Vision: {m.supportsVision ? "Yes" : "No"} • Streaming: Yes</div>
            </div>
            <Button
              size="sm"
              variant={selectedModel === m.id ? "primary" : "secondary"}
              onClick={() => setSelectedModel(m.provider, m.id)}
              className="mt-4 w-full"
            >
              {selectedModel === m.id ? "Active Default" : "Select Model"}
            </Button>
          </Card>
        ))}
      </div>

      <Card>
        <h2 className="text-sm font-semibold text-white mb-2">Your Token Consumption</h2>
        <div className="grid gap-3 sm:grid-cols-3 text-xs">
          <div className="rounded-xl bg-white/5 p-3">
            <div className="text-zinc-400">Total Requests</div>
            <div className="mt-1 text-lg font-bold text-white">{usage?.totalRequests ?? 0}</div>
          </div>
          <div className="rounded-xl bg-white/5 p-3">
            <div className="text-zinc-400">Total Tokens</div>
            <div className="mt-1 text-lg font-bold text-white">
              {(usage?.totalTokens ?? 0).toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl bg-white/5 p-3">
            <div className="text-zinc-400">Estimated Cost</div>
            <div className="mt-1 text-lg font-bold text-cyan-300">
              ${(usage?.estimatedCostUsd ?? 0).toFixed(5)}
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
