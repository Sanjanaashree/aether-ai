import { create } from "zustand";
import { apiRequest } from "../lib/api";

export interface ModelInfo {
  id: string;
  provider: "gemini" | "openai";
  displayName: string;
  description: string;
  contextWindow: number;
  supportsVision: boolean;
  supportsStreaming: boolean;
  supportsTools: boolean;
  inputCostPer1M: number;
  outputCostPer1M: number;
  configured: boolean;
}

export interface UsageSummary {
  totalRequests: number;
  totalTokens: number;
  estimatedCostUsd: number;
  monthlyTokenLimit: number;
  tier: string;
}

interface AppState {
  models: ModelInfo[];
  selectedProvider: "gemini" | "openai";
  selectedModel: string;
  usage: UsageSummary | null;
  notifications: Array<{ id: string; title: string; detail: string; time: string }>;
  setSelectedModel: (provider: "gemini" | "openai", model: string) => void;
  loadGatewayData: () => Promise<void>;
  pushNotification: (title: string, detail: string) => void;
}

export const useAppStore = create<AppState>((set) => ({
  models: [],
  selectedProvider: "gemini",
  selectedModel: "gemini-3.5-flash-lite",
  usage: null,
  notifications: [
    {
      id: "welcome",
      title: "AETHER AI Workspace Ready",
      detail: "Select Gemini or OpenAI models in the top bar.",
      time: "Just now"
    }
  ],
  setSelectedModel: (provider, model) =>
    set({ selectedProvider: provider, selectedModel: model }),
  loadGatewayData: async () => {
    try {
      const [modelsRes, usageRes] = await Promise.all([
        apiRequest<{ models: ModelInfo[] }>("/api/gateway/models"),
        apiRequest<UsageSummary>("/api/gateway/usage")
      ]);
      set({ models: modelsRes.models, usage: usageRes });
    } catch {
      // Unauthenticated or API unreachable
    }
  },
  pushNotification: (title, detail) =>
    set((s) => ({
      notifications: [
        { id: String(Date.now()), title, detail, time: "Now" },
        ...s.notifications.slice(0, 9)
      ]
    }))
}));
