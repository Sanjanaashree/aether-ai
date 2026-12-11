export function normalizeApiBase(rawUrl: string | undefined): string {
  const trimmed = (rawUrl || "").trim().replace(/\/+$/, "");
  if (!trimmed) return "";

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(
      `Invalid VITE_API_URL "${trimmed}". Expected an HTTPS backend API origin such as https://your-api-domain.onrender.com.`
    );
  }

  if (parsed.hostname === "vercel.com" || parsed.hostname.endsWith(".vercel.com")) {
    throw new Error(
      `VITE_API_URL is misconfigured to a Vercel dashboard URL (${parsed.origin}). Set VITE_API_URL to your deployed Express backend URL.`
    );
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error(`VITE_API_URL must use http or https protocol, received "${parsed.protocol}".`);
  }

  return parsed.origin;
}

function resolveApiBase(): string {
  return normalizeApiBase(import.meta.env.VITE_API_URL);
}

export function apiUrl(path: string): string {
  const base = resolveApiBase();
  return `${base}${path}`;
}

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  let targetUrl: string;
  try {
    targetUrl = apiUrl(path);
  } catch (err) {
    throw new ApiError(
      0,
      "API_BASE_MISCONFIGURED",
      err instanceof Error ? err.message : "Frontend API URL is misconfigured."
    );
  }

  const isFormData = options.body instanceof FormData;
  let res: Response;
  try {
    res = await fetch(targetUrl, {
      ...options,
      credentials: "include",
      headers: {
        ...(isFormData ? {} : { "Content-Type": "application/json" }),
        ...(options.headers || {})
      }
    });
  } catch {
    throw new ApiError(
      0,
      "NETWORK_ERROR",
      "Unable to reach the AETHER AI backend API. Verify VITE_API_URL points to your live HTTPS backend and CORS allows this origin."
    );
  }

  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.ok) {
    const code = json?.error?.code || `HTTP_${res.status}`;
    const message = json?.error?.message || res.statusText || "Request failed";
    throw new ApiError(res.status, code, message, json?.error?.details);
  }
  return json.data as T;
}

export interface StreamCallbacks {
  onMeta?: (meta: { provider: string; model: string; userMessageId?: string }) => void;
  onDelta?: (delta: string) => void;
  onDone?: (payload: {
    content: string;
    provider: string;
    model: string;
    usage?: { totalTokens: number; estimatedCostUsd: number };
    assistantMessageId?: string;
  }) => void;
  onError?: (err: { code: string; message: string }) => void;
}

export async function streamConversationMessage(
  conversationId: string,
  body: Record<string, unknown>,
  callbacks: StreamCallbacks,
  signal?: AbortSignal
) {
  let targetUrl: string;
  try {
    targetUrl = apiUrl(`/api/conversations/${conversationId}/stream`);
  } catch (err) {
    throw new ApiError(
      0,
      "API_BASE_MISCONFIGURED",
      err instanceof Error ? err.message : "Frontend API URL is misconfigured."
    );
  }

  let res: Response;
  try {
    res = await fetch(targetUrl, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal
    });
  } catch {
    throw new ApiError(
      0,
      "NETWORK_ERROR",
      "Unable to reach the AETHER AI backend API for streaming. Verify VITE_API_URL and backend CORS."
    );
  }

  if (!res.ok) {
    const json = await res.json().catch(() => null);
    throw new ApiError(
      res.status,
      json?.error?.code || "STREAM_HTTP_ERROR",
      json?.error?.message || "Failed to start AI stream"
    );
  }

  const reader = res.body?.getReader();
  if (!reader) throw new Error("ReadableStream not supported");
  const decoder = new TextDecoder();
  let buffer = "";
  let donePayload: {
    content: string;
    provider: string;
    model: string;
    usage?: { totalTokens: number; estimatedCostUsd: number };
    assistantMessageId?: string;
  } | null = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n\n");
    buffer = lines.pop() || "";

    for (const block of lines) {
      const dataLine = block
        .split("\n")
        .find((l) => l.startsWith("data: "));
      if (!dataLine) continue;
      try {
        const evt = JSON.parse(dataLine.slice(6));
        if (evt.type === "meta") callbacks.onMeta?.(evt);
        if (evt.type === "delta" && evt.delta) callbacks.onDelta?.(evt.delta);
        if (evt.type === "done") {
          donePayload = evt;
        }
        if (evt.type === "saved" && donePayload) {
          donePayload.assistantMessageId = evt.assistantMessageId;
        }
        if (evt.type === "error") {
          callbacks.onError?.(evt.error || { code: "STREAM_ERROR", message: "Stream error" });
        }
      } catch {
        // Ignore malformed SSE fragment
      }
    }
  }

  if (donePayload) {
    callbacks.onDone?.(donePayload);
  }
}
