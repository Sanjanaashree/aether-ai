import OpenAI from "openai";
import { capabilities, env } from "../config/env.js";
import { AppError } from "../middleware/security.js";

export function getImageProviderStatus() {
  const configured = capabilities.hasImageGen();
  return {
    configured,
    provider: configured ? "openai" : "none",
    model: configured ? "dall-e-3" : null,
    message: configured
      ? "OpenAI Image Generation (dall-e-3) is active."
      : "Image generation requires IMAGE_PROVIDER=openai and OPENAI_API_KEY."
  };
}

export async function generateImageAsset(params: {
  prompt: string;
  size?: "1024x1024" | "1792x1024" | "1024x1792";
}): Promise<{ url: string; revisedPrompt?: string }> {
  if (!capabilities.hasImageGen()) {
    throw new AppError(
      503,
      "IMAGE_PROVIDER_NOT_CONFIGURED",
      "Image generation provider is not configured. Set IMAGE_PROVIDER=openai and OPENAI_API_KEY."
    );
  }

  const client = new OpenAI({ apiKey: env.OPENAI_API_KEY });
  const response = await client.images.generate({
    model: "dall-e-3",
    prompt: params.prompt,
    n: 1,
    size: params.size ?? "1024x1024"
  });

  const item = response.data?.[0];
  if (!item?.url) {
    throw new AppError(502, "IMAGE_GENERATION_FAILED", "Image provider returned no URL.");
  }

  return {
    url: item.url,
    revisedPrompt: item.revised_prompt
  };
}
