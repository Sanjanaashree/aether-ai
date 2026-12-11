import { GoogleGenerativeAI, type Content, type Part } from "@google/generative-ai";
import { capabilities, env } from "../../config/env.js";
import { AppError } from "../../middleware/security.js";
import type { GatewayMessageInput, ProviderAdapter } from "../types.js";

function toGeminiParts(msg: GatewayMessageInput): Part[] {
  const parts: Part[] = [];
  let text = msg.content;
  if (msg.attachments?.length) {
    for (const att of msg.attachments) {
      if (att.mimeType.startsWith("image/") && att.base64Data) {
        parts.push({
          inlineData: {
            mimeType: att.mimeType,
            data: att.base64Data
          }
        });
      } else if (att.extractedText) {
        text += `\n\n[Attached file: ${att.filename}]\n${att.extractedText.slice(0, 12000)}`;
      }
    }
  }
  parts.unshift({ text });
  return parts;
}

function buildGeminiContents(messages: GatewayMessageInput[]): Content[] {
  return messages
    .filter((m) => m.role !== "system")
    .map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: toGeminiParts(m)
    }));
}

export class GeminiAdapter implements ProviderAdapter {
  readonly providerId = "gemini" as const;

  isConfigured(): boolean {
    return capabilities.hasGoogle();
  }

  private getClient(apiKeyOverride?: string): GoogleGenerativeAI {
    const key = apiKeyOverride?.trim() || env.GEMINI_API_KEY.trim();
    if (!key) {
      throw new AppError(
        503,
        "PROVIDER_NOT_CONFIGURED",
        "Google Gemini API key (GEMINI_API_KEY) is not configured on the server or in user settings."
      );
    }
    return new GoogleGenerativeAI(key);
  }

  async generate(request: {
    model: string;
    systemPrompt?: string;
    messages: GatewayMessageInput[];
    temperature?: number;
    maxTokens?: number;
    apiKeyOverride?: string;
    signal?: AbortSignal;
  }) {
    const client = this.getClient(request.apiKeyOverride);
    const model = client.getGenerativeModel({
      model: request.model,
      systemInstruction: request.systemPrompt
    });

    const result = await model.generateContent(
      {
        contents: buildGeminiContents(request.messages),
        generationConfig: {
          temperature: request.temperature,
          maxOutputTokens: request.maxTokens
        }
      },
      { signal: request.signal }
    );

    const response = result.response;
    return {
      content: response.text(),
      inputTokens: response.usageMetadata?.promptTokenCount ?? 0,
      outputTokens: response.usageMetadata?.candidatesTokenCount ?? 0
    };
  }

  async *stream(request: {
    model: string;
    systemPrompt?: string;
    messages: GatewayMessageInput[];
    temperature?: number;
    maxTokens?: number;
    apiKeyOverride?: string;
    signal?: AbortSignal;
  }) {
    const client = this.getClient(request.apiKeyOverride);
    const model = client.getGenerativeModel({
      model: request.model,
      systemInstruction: request.systemPrompt
    });

    const streamResult = await model.generateContentStream(
      {
        contents: buildGeminiContents(request.messages),
        generationConfig: {
          temperature: request.temperature,
          maxOutputTokens: request.maxTokens
        }
      },
      { signal: request.signal }
    );

    for await (const chunk of streamResult.stream) {
      const text = chunk.text();
      if (text) {
        yield { delta: text };
      }
    }

    const final = await streamResult.response;
    yield {
      inputTokens: final.usageMetadata?.promptTokenCount ?? 0,
      outputTokens: final.usageMetadata?.candidatesTokenCount ?? 0
    };
  }

  async healthCheck() {
    if (!this.isConfigured()) {
      return {
        provider: this.providerId,
        configured: false,
        healthy: false,
        message: "GOOGLE_API_KEY is not set"
      };
    }
    return {
      provider: this.providerId,
      configured: true,
      healthy: true,
      message: "Gemini API key configured and adapter ready"
    };
  }
}
