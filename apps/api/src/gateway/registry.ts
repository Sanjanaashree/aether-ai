import { capabilities } from "../config/env.js";
import type { AIProviderId, ModelDefinition, TaskClassification } from "./types.js";

export const MODEL_REGISTRY: ModelDefinition[] = [
  {
    id: "gemini-3.5-flash-lite",
    provider: "gemini",
    displayName: "Gemini 1.5 Flash",
    description: "Fast multimodal reasoning and streaming for chat, research, and agent tasks.",
    contextWindow: 1000000,
    maxOutputTokens: 8192,
    supportsStreaming: true,
    supportsVision: true,
    supportsTools: true,
    inputCostPer1M: 0.15,
    outputCostPer1M: 0.6,
    strengths: ["chat", "research", "creative", "vision", "agent"]
  },
  {
    id: "gemini-3.5-flash-lite",
    provider: "gemini",
    displayName: "Gemini 1.5 Pro",
    description: "Deep reasoning model for complex coding, architecture, and research synthesis.",
    contextWindow: 1000000,
    maxOutputTokens: 8192,
    supportsStreaming: true,
    supportsVision: true,
    supportsTools: true,
    inputCostPer1M: 1.25,
    outputCostPer1M: 5.0,
    strengths: ["coding", "research", "agent"]
  },
  {
    id: "gemini-3.5-flash-lite",
    provider: "gemini",
    displayName: "Gemini 2.0 Flash",
    description: "Low-latency general purpose multimodal model.",
    contextWindow: 1000000,
    maxOutputTokens: 8192,
    supportsStreaming: true,
    supportsVision: true,
    supportsTools: true,
    inputCostPer1M: 0.1,
    outputCostPer1M: 0.4,
    strengths: ["chat", "creative", "vision"]
  },
  {
    id: "gpt-4o-mini",
    provider: "openai",
    displayName: "GPT-4o mini",
    description: "Cost-efficient fast OpenAI model with vision and structured output.",
    contextWindow: 128000,
    maxOutputTokens: 16384,
    supportsStreaming: true,
    supportsVision: true,
    supportsTools: true,
    inputCostPer1M: 0.15,
    outputCostPer1M: 0.6,
    strengths: ["chat", "creative", "vision", "agent"]
  },
  {
    id: "gpt-4o",
    provider: "openai",
    displayName: "GPT-4o",
    description: "Flagship OpenAI omni model for high-accuracy coding, analysis, and multimodal tasks.",
    contextWindow: 128000,
    maxOutputTokens: 16384,
    supportsStreaming: true,
    supportsVision: true,
    supportsTools: true,
    inputCostPer1M: 2.5,
    outputCostPer1M: 10.0,
    strengths: ["coding", "research", "vision", "agent", "creative"]
  },
  {
    id: "o3-mini",
    provider: "openai",
    displayName: "o3-mini",
    description: "Dedicated reasoning model for algorithmic debugging and multi-step planning.",
    contextWindow: 200000,
    maxOutputTokens: 100000,
    supportsStreaming: true,
    supportsVision: false,
    supportsTools: true,
    inputCostPer1M: 1.1,
    outputCostPer1M: 4.4,
    strengths: ["coding", "agent", "research"]
  }
];

export function getModelDefinition(modelId: string): ModelDefinition | undefined {
  return MODEL_REGISTRY.find((m) => m.id === modelId);
}

export function isProviderConfigured(provider: AIProviderId): boolean {
  if (provider === "gemini") return capabilities.hasGoogle();
  if (provider === "openai") return capabilities.hasOpenAI();
  return false;
}

export function listAvailableModels() {
  return MODEL_REGISTRY.map((model) => ({
    ...model,
    configured: isProviderConfigured(model.provider)
  }));
}

export function classifyPrompt(text: string, fallback: TaskClassification = "chat"): TaskClassification {
  const lower = text.toLowerCase();
  if (/\b(code|typescript|react|bug|stack trace|function|sql|refactor|api)\b/.test(lower)) {
    return "coding";
  }
  if (/\b(research|cite|sources|compare|study|literature|report)\b/.test(lower)) {
    return "research";
  }
  if (/\b(article|blog|tweet|post|translate|summarize|rewrite|outline)\b/.test(lower)) {
    return "creative";
  }
  return fallback;
}

export function selectAutomaticModel(classification: TaskClassification, requiresVision = false): ModelDefinition {
  const candidates = MODEL_REGISTRY.filter((m) => {
    if (!isProviderConfigured(m.provider)) return false;
    if (requiresVision && !m.supportsVision) return false;
    return true;
  });

  if (candidates.length === 0) {
    return MODEL_REGISTRY[0];
  }

  const matched = candidates.find((m) => m.strengths.includes(classification));
  return matched || candidates[0];
}

export function estimateCostUsd(modelId: string, inputTokens: number, outputTokens: number): number {
  const def = getModelDefinition(modelId);
  if (!def) return 0;
  const cost =
    (inputTokens / 1_000_000) * def.inputCostPer1M +
    (outputTokens / 1_000_000) * def.outputCostPer1M;
  return Number(cost.toFixed(6));
}
