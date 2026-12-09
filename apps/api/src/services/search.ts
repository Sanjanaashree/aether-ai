import { capabilities, env } from "../config/env.js";

export interface WebSearchResult {
  title: string;
  url: string;
  snippet: string;
  publishedAt?: string;
  verified: boolean;
}

export interface SearchResponse {
  configured: boolean;
  provider: string;
  results: WebSearchResult[];
  configurationMessage?: string;
}

export async function executeWebSearch(query: string, maxResults = 6): Promise<SearchResponse> {
  if (!capabilities.hasSearch()) {
    return {
      configured: false,
      provider: env.SEARCH_PROVIDER,
      results: [],
      configurationMessage:
        "Live web search provider is not configured. Set SEARCH_PROVIDER=tavily (with TAVILY_API_KEY) or SEARCH_PROVIDER=serper (with SERPER_API_KEY) in server environment variables."
    };
  }

  if (env.SEARCH_PROVIDER === "tavily") {
    const res = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: env.TAVILY_API_KEY,
        query,
        max_results: maxResults,
        include_answer: false
      })
    });
    if (!res.ok) {
      throw new Error(`Tavily search failed with status ${res.status}`);
    }
    const json = (await res.json()) as {
      results?: Array<{ title?: string; url?: string; content?: string }>;
    };
    return {
      configured: true,
      provider: "tavily",
      results: (json.results || []).map((r) => ({
        title: r.title || "Untitled Source",
        url: r.url || "",
        snippet: r.content || "",
        verified: Boolean(r.url)
      }))
    };
  }

  const res = await fetch("https://google.serper.dev/search", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-API-KEY": env.SERPER_API_KEY
    },
    body: JSON.stringify({ q: query, num: maxResults })
  });
  if (!res.ok) {
    throw new Error(`Serper search failed with status ${res.status}`);
  }
  const json = (await res.json()) as {
    organic?: Array<{ title?: string; link?: string; snippet?: string; date?: string }>;
  };
  return {
    configured: true,
    provider: "serper",
    results: (json.organic || []).map((r) => ({
      title: r.title || "Untitled Source",
      url: r.link || "",
      snippet: r.snippet || "",
      publishedAt: r.date,
      verified: Boolean(r.link)
    }))
  };
}
