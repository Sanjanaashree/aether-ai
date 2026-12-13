import OpenAI from "openai";
import { env } from "../config/env.js";
import { AppError } from "../middleware/security.js";

function hasRealOpenAIKey() {
  return Boolean(
    env.IMAGE_PROVIDER === "openai" &&
      env.OPENAI_API_KEY &&
      env.OPENAI_API_KEY.startsWith("sk-") &&
      env.OPENAI_API_KEY !== "sk-placeholder"
  );
}

export function getImageProviderStatus() {
  const useOpenAI = hasRealOpenAIKey();
  return {
    configured: true,
    provider: useOpenAI ? "openai" : "pollinations",
    model: useOpenAI ? "dall-e-3" : "flux-free",
    message: useOpenAI
      ? "OpenAI Image Generation (dall-e-3) is active."
      : "Free AI Image Generation (Pollinations Flux) is active."
  };
}

export async function generateImageAsset(params: {
  prompt: string;
  size?: "1024x1024" | "1792x1024" | "1024x1792";
}): Promise<{ url: string; revisedPrompt?: string }> {
  if (!hasRealOpenAIKey()) {
    const [wStr, hStr] = (params.size || "1024x1024").split("x");
    const width = Number(wStr) || 1024;
    const height = Number(hStr) || 1024;
    const seed = Math.floor(Math.random() * 1_000_000);
    const encodedPrompt = encodeURIComponent(params.prompt.trim());

    return {
      url: `https://pollinations.ai{encodedPrompt}?width=${width}&height=${height}&seed=${seed}&nologo=true`,
      revisedPrompt: params.prompt.trim()
    };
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
