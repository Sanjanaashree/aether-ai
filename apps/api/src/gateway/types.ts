export type AIProviderId = "gemini" | "openai";

export type TaskClassification =
  | "chat"
  | "coding"
  | "research"
  | "creative"
  | "vision"
  | "agent";

export interface ModelDefinition {
  id: string;
  provider: AIProviderId;
  displayName: string;
  description: string;
  contextWindow: number;
  maxOutputTokens: number;
  supportsStreaming: boolean;
  supportsVision: boolean;
  supportsTools: boolean;
  inputCostPer1M: number;
  outputCostPer1M: number;
  strengths: TaskClassification[];
}

export interface GatewayAttachmentInput {
  filename: string;
  mimeType: string;
  base64Data?: string;
  extractedText?: string;
}

export interface GatewayMessageInput {
  role: "system" | "user" | "assistant";
  content: string;
  attachments?: GatewayAttachmentInput[];
}

export interface GatewayRequest {
  userId: string;
  module: string;
  messages: GatewayMessageInput[];
  systemPrompt?: string;
  provider?: AIProviderId;
  model?: string;
  selectionPolicy?: "explicit" | "auto";
  classification?: TaskClassification;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
}

export interface TokenUsageSummary {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  estimatedCostUsd: number;
}

export interface GatewayResponse {
  provider: AIProviderId;
  model: string;
  content: string;
  usage: TokenUsageSummary;
  latencyMs: number;
}

export interface GatewayStreamEvent {
  type: "meta" | "delta" | "done" | "error";
  provider?: AIProviderId;
  model?: string;
  delta?: string;
  content?: string;
  usage?: TokenUsageSummary;
  latencyMs?: number;
  error?: { code: string; message: string };
}

export interface ProviderAdapter {
  readonly providerId: AIProviderId;
  isConfigured(): boolean;
  generate(request: {
    model: string;
    systemPrompt?: string;
    messages: GatewayMessageInput[];
    temperature?: number;
    maxTokens?: number;
    apiKeyOverride?: string;
    signal?: AbortSignal;
  }): Promise<{
    content: string;
    inputTokens: number;
    outputTokens: number;
  }>;
  stream(request: {
    model: string;
    systemPrompt?: string;
    messages: GatewayMessageInput[];
    temperature?: number;
    maxTokens?: number;
    apiKeyOverride?: string;
    signal?: AbortSignal;
  }): AsyncGenerator<{
    delta?: string;
    inputTokens?: number;
    outputTokens?: number;
  }>;
  healthCheck(): Promise<{
    provider: AIProviderId;
    configured: boolean;
    healthy: boolean;
    message: string;
  }>;
}
