import OpenAI from "openai";
import type { ChatCompletionMessageParam } from "openai/resources/chat/completions";
import { capabilities, env } from "../../config/env.js";
import { AppError } from "../../middleware/security.js";
import type { GatewayMessageInput, ProviderAdapter } from "../types.js";

function toOpenAIMessages(
  messages: GatewayMessageInput[],
  systemPrompt?: string
): ChatCompletionMessageParam[] {
  const out: ChatCompletionMessageParam[] = [];
  if (systemPrompt) {
    out.push({ role: "system", content: systemPrompt });
  }

  for (const msg of messages) {
    if (msg.role === "system") {
      out.push({ role: "system", content: msg.content });
      continue;
    }

    if (msg.role === "assistant") {
      out.push({ role: "assistant", content: msg.content });
      continue;
    }

    const hasImages = msg.attachments?.some((a) => a.mimeType.startsWith("image/") && a.base64Data);
    let textContent = msg.content;
    if (msg.attachments?.length) {
      for (const att of msg.attachments) {
        if (!att.mimeType.startsWith("image/") && att.extractedText) {
          textContent += `\n\n[Attached file: ${att.filename}]\n${att.extractedText.slice(0, 12000)}`;
        }
      }
    }

    if (hasImages) {
      const parts: OpenAI.Chat.Completions.ChatCompletionContentPart[] = [
        { type: "text", text: textContent }
      ];
      for (const att of msg.attachments || []) {
        if (att.mimeType.startsWith("image/") && att.base64Data) {
          parts.push({
            type: "image_url",
            image_url: {
              url: `data:${att.mimeType};base64,${att.base64Data}`
            }
          });
        }
      }
      out.push({ role: "user", content: parts });
    } else {
      out.push({ role: "user", content: textContent });
    }
  }

  return out;
}

export class OpenAIAdapter implements ProviderAdapter {
  readonly providerId = "openai" as const;

  isConfigured(): boolean {
    return capabilities.hasOpenAI();
  }

  private getClient(apiKeyOverride?: string): OpenAI {
    const key = apiKeyOverride?.trim() || env.OPENAI_API_KEY.trim();
    if (!key) {
      throw new AppError(
        503,
        "PROVIDER_NOT_CONFIGURED",
        "OpenAI API key (OPENAI_API_KEY) is not configured on the server or in user settings."
      );
    }
    return new OpenAI({ apiKey: key });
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
    const isReasoningModel = request.model.startsWith("o3");
    const completion = await client.chat.completions.create(
      {
        model: request.model,
        messages: toOpenAIMessages(request.messages, request.systemPrompt),
        ...(isReasoningModel ? {} : { temperature: request.temperature }),
        ...(request.maxTokens ? { max_completion_tokens: request.maxTokens } : {})
      },
      { signal: request.signal }
    );

    return {
      content: completion.choices[0]?.message?.content ?? "",
      inputTokens: completion.usage?.prompt_tokens ?? 0,
      outputTokens: completion.usage?.completion_tokens ?? 0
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
    const isReasoningModel = request.model.startsWith("o3");
    const stream = await client.chat.completions.create(
      {
        model: request.model,
        messages: toOpenAIMessages(request.messages, request.systemPrompt),
        stream: true,
        stream_options: { include_usage: true },
        ...(isReasoningModel ? {} : { temperature: request.temperature }),
        ...(request.maxTokens ? { max_completion_tokens: request.maxTokens } : {})
      },
      { signal: request.signal }
    );

    let inputTokens = 0;
    let outputTokens = 0;
    for await (const chunk of stream) {
      const delta = chunk.choices[0]?.delta?.content;
      if (delta) {
        yield { delta };
      }
      if (chunk.usage) {
        inputTokens = chunk.usage.prompt_tokens ?? 0;
        outputTokens = chunk.usage.completion_tokens ?? 0;
      }
    }

    yield { inputTokens, outputTokens };
  }

  async healthCheck() {
    if (!this.isConfigured()) {
      return {
        provider: this.providerId,
        configured: false,
        healthy: false,
        message: "OPENAI_API_KEY is not set"
      };
    }
    return {
      provider: this.providerId,
      configured: true,
      healthy: true,
      message: "OpenAI API key configured and adapter ready"
    };
  }
}
