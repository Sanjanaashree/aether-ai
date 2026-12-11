import { env } from "../config/env.js";
import { decryptSecret } from "../lib/crypto.js";
import { getPrisma } from "../lib/prisma.js";
import { AppError } from "../middleware/security.js";
import { GeminiAdapter } from "./adapters/gemini.js";
import { OpenAIAdapter } from "./adapters/openai.js";
import {
  classifyPrompt,
  estimateCostUsd,
  getModelDefinition,
  listAvailableModels,
  selectAutomaticModel
} from "./registry.js";
import type {
  AIProviderId,
  GatewayRequest,
  GatewayResponse,
  GatewayStreamEvent,
  ProviderAdapter
} from "./types.js";

function isTransientError(err: unknown): boolean {
  if (err instanceof AppError) return false;
  const msg = err instanceof Error ? err.message.toLowerCase() : "";
  return (
    msg.includes("429") ||
    msg.includes("503") ||
    msg.includes("timeout") ||
    msg.includes("econnreset") ||
    msg.includes("temporarily")
  );
}

async function sleep(ms: number) {
  await new Promise((r) => setTimeout(r, ms));
}

export class AetherModelGateway {
  private adapters: Record<AIProviderId, ProviderAdapter>;

  constructor(customAdapters?: Partial<Record<AIProviderId, ProviderAdapter>>) {
    this.adapters = {
      gemini: customAdapters?.gemini ?? new GeminiAdapter(),
      openai: customAdapters?.openai ?? new OpenAIAdapter()
    };
  }

  getAdapter(provider: AIProviderId): ProviderAdapter {
    return this.adapters[provider];
  }

  listModels() {
    return listAvailableModels().map((m) => ({
      ...m,
      configured: this.adapters[m.provider].isConfigured()
    }));
  }

  private async resolveUserApiKey(
    userId: string,
    provider: AIProviderId
  ): Promise<string | undefined> {
    try {
      const prisma = getPrisma();
      const cfg = await prisma.aIProviderConfiguration?.findUnique?.({
        where: { userId_provider: { userId, provider } }
      });
      if (cfg?.isEnabled && cfg.encryptedKey) {
        return decryptSecret(cfg.encryptedKey);
      }
    } catch {
      // Fallback to server-side environment key
    }
    return undefined;
  }

  resolveSelection(request: GatewayRequest, hasUserOverride = false): {
    provider: AIProviderId;
    model: string;
    policy: "explicit" | "auto";
  } {
    const policy = request.selectionPolicy ?? (request.model || request.provider ? "explicit" : "auto");

    if (policy === "explicit") {
      const requestedModel = request.model;
      const modelDef = requestedModel ? getModelDefinition(requestedModel) : undefined;
      const provider: AIProviderId =
        request.provider ?? modelDef?.provider ?? "gemini";
      const model =
        requestedModel ?? (provider === "openai" ? env.OPENAI_MODEL : env.GEMINI_MODEL);

      if (modelDef && request.provider && modelDef.provider !== request.provider) {
        throw new AppError(
          400,
          "MODEL_PROVIDER_MISMATCH",
          `Model '${model}' belongs to '${modelDef.provider}', not '${request.provider}'.`
        );
      }

      // Never silently switch providers when the user explicitly selected one.
      const adapter = this.adapters[provider];
      if (!adapter.isConfigured() && !hasUserOverride) {
        throw new AppError(
          503,
          "PROVIDER_NOT_CONFIGURED",
          `Selected provider '${provider}' is not configured. Add its API key in server environment or Settings.`
        );
      }

      return { provider, model, policy: "explicit" };
    }

    const lastUserText =
      [...request.messages].reverse().find((m) => m.role === "user")?.content ?? "";
    const hasImages = request.messages.some((m) =>
      m.attachments?.some((a) => a.mimeType.startsWith("image/"))
    );
    const classification =
      request.classification ?? classifyPrompt(lastUserText, "chat");
    const chosen = selectAutomaticModel(classification, hasImages);
    const adapter = this.adapters[chosen.provider];
    if (!adapter.isConfigured()) {
      const fallbackProvider = chosen.provider === "gemini" ? "openai" : "gemini";
      if (!this.adapters[fallbackProvider].isConfigured() && !hasUserOverride) {
        throw new AppError(
          503,
          "NO_AI_PROVIDER_CONFIGURED",
          "No AI provider API keys are configured. Set GEMINI_API_KEY or OPENAI_API_KEY (or add a key in Settings)."
        );
      }
      return {
        provider: fallbackProvider,
        model: fallbackProvider === "openai" ? env.OPENAI_MODEL : env.GEMINI_MODEL,
        policy: "auto"
      };
    }

    return { provider: chosen.provider, model: chosen.id, policy: "auto" };
  }

  private async recordUsage(params: {
    userId: string;
    provider: string;
    model: string;
    module: string;
    inputTokens: number;
    outputTokens: number;
    latencyMs: number;
    success: boolean;
    errorCode?: string;
  }) {
    const totalTokens = params.inputTokens + params.outputTokens;
    const estimatedCost = estimateCostUsd(
      params.model,
      params.inputTokens,
      params.outputTokens
    );
    try {
      await getPrisma().modelUsage.create({
        data: {
          userId: params.userId,
          provider: params.provider,
          model: params.model,
          module: params.module,
          inputTokens: params.inputTokens,
          outputTokens: params.outputTokens,
          totalTokens,
          estimatedCost,
          latencyMs: params.latencyMs,
          success: params.success,
          errorCode: params.errorCode ?? null
        }
      });
    } catch {
      // Usage persistence failures must not drop an already completed response
    }
    return {
      inputTokens: params.inputTokens,
      outputTokens: params.outputTokens,
      totalTokens,
      estimatedCostUsd: estimatedCost
    };
  }

  async generate(request: GatewayRequest): Promise<GatewayResponse> {
    const tentativeProvider: AIProviderId =
      request.provider ??
      (request.model ? getModelDefinition(request.model)?.provider : undefined) ??
      "gemini";
    const apiKeyOverride = await this.resolveUserApiKey(request.userId, tentativeProvider);
    const { provider, model } = this.resolveSelection(request, Boolean(apiKeyOverride));
    const adapter = this.adapters[provider];
    const resolvedKey =
      provider === tentativeProvider
        ? apiKeyOverride
        : await this.resolveUserApiKey(request.userId, provider);
    const timeoutMs = request.timeoutMs ?? 60_000;
    const start = Date.now();
    let lastError: unknown;

    for (let attempt = 0; attempt < 2; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await adapter.generate({
          model,
          systemPrompt: request.systemPrompt,
          messages: request.messages,
          temperature: request.temperature,
          maxTokens: request.maxTokens,
          apiKeyOverride: resolvedKey,
          signal: controller.signal
        });
        clearTimeout(timer);
        const latencyMs = Date.now() - start;
        const usage = await this.recordUsage({
          userId: request.userId,
          provider,
          model,
          module: request.module,
          inputTokens: res.inputTokens,
          outputTokens: res.outputTokens,
          latencyMs,
          success: true
        });
        return {
          provider,
          model,
          content: res.content,
          usage,
          latencyMs
        };
      } catch (err) {
        clearTimeout(timer);
        lastError = err;
        if (attempt === 0 && isTransientError(err)) {
          await sleep(400);
          continue;
        }
        break;
      }
    }

    const latencyMs = Date.now() - start;
    await this.recordUsage({
      userId: request.userId,
      provider,
      model,
      module: request.module,
      inputTokens: 0,
      outputTokens: 0,
      latencyMs,
      success: false,
      errorCode: lastError instanceof AppError ? lastError.code : "PROVIDER_ERROR"
    });

    if (lastError instanceof AppError) throw lastError;
    throw new AppError(
      502,
      "AI_PROVIDER_ERROR",
      lastError instanceof Error ? lastError.message : "AI provider request failed"
    );
  }

  async *stream(request: GatewayRequest): AsyncGenerator<GatewayStreamEvent> {
    const tentativeProvider: AIProviderId =
      request.provider ??
      (request.model ? getModelDefinition(request.model)?.provider : undefined) ??
      "gemini";
    const apiKeyOverride = await this.resolveUserApiKey(request.userId, tentativeProvider);
    const { provider, model } = this.resolveSelection(request, Boolean(apiKeyOverride));
    const adapter = this.adapters[provider];
    const resolvedKey =
      provider === tentativeProvider
        ? apiKeyOverride
        : await this.resolveUserApiKey(request.userId, provider);
    const timeoutMs = request.timeoutMs ?? 90_000;
    const start = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    yield { type: "meta", provider, model };

    let fullContent = "";
    let inputTokens = 0;
    let outputTokens = 0;

    try {
      for await (const chunk of adapter.stream({
        model,
        systemPrompt: request.systemPrompt,
        messages: request.messages,
        temperature: request.temperature,
        maxTokens: request.maxTokens,
        apiKeyOverride: resolvedKey,
        signal: controller.signal
      })) {
        if (chunk.delta) {
          fullContent += chunk.delta;
          yield { type: "delta", delta: chunk.delta };
        }
        if (typeof chunk.inputTokens === "number") inputTokens = chunk.inputTokens;
        if (typeof chunk.outputTokens === "number") outputTokens = chunk.outputTokens;
      }

      clearTimeout(timer);
      const latencyMs = Date.now() - start;
      const usage = await this.recordUsage({
        userId: request.userId,
        provider,
        model,
        module: request.module,
        inputTokens,
        outputTokens,
        latencyMs,
        success: true
      });

      yield {
        type: "done",
        provider,
        model,
        content: fullContent,
        usage,
        latencyMs
      };
    } catch (err) {
      clearTimeout(timer);
      const latencyMs = Date.now() - start;
      const code = err instanceof AppError ? err.code : "STREAM_ERROR";
      const message = err instanceof Error ? err.message : "Streaming failed";
      await this.recordUsage({
        userId: request.userId,
        provider,
        model,
        module: request.module,
        inputTokens: 0,
        outputTokens: 0,
        latencyMs,
        success: false,
        errorCode: code
      });
      yield {
        type: "error",
        error: { code, message }
      };
    }
  }

  async healthCheck() {
    const [gemini, openai] = await Promise.all([
      this.adapters.gemini.healthCheck(),
      this.adapters.openai.healthCheck()
    ]);
    return { gemini, openai };
  }
}

export const gateway = new AetherModelGateway();
