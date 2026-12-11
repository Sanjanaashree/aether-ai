const API_BASE = import.meta.env.VITE_API_URL || "";

export function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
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
  const isFormData = options.body instanceof FormData;
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: "include",
    headers: {
      ...(isFormData ? {} : { "Content-Type": "application/json" }),
      ...(options.headers || {})
    }
  });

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
  const res = await fetch(`${API_BASE}/api/conversations/${conversationId}/stream`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal
  });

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
