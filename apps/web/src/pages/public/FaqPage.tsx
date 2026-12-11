import React from "react";
import { PublicNav } from "../../components/layout/PublicNav";
import { Badge, Card } from "../../components/ui/Primitives";

const FAQS = [
  {
    q: "Which AI providers does AETHER AI support?",
    a: "AETHER AI integrates the official Google Gemini and OpenAI SDKs through a central server-side Model Gateway. Either provider works independently."
  },
  {
    q: "Are my API keys exposed to the browser?",
    a: "Never. Server keys live strictly in backend environment variables, and per-user keys saved in Settings are encrypted with AES-256-GCM at rest."
  },
  {
    q: "How do Agent Studio approval gates work?",
    a: "Mutating or external tools (such as writing project files or web search) pause task execution in AWAITING_APPROVAL until you explicitly approve or reject the ToolRun."
  },
  {
    q: "Can arbitrary user code execute on the Express API server?",
    a: "No. Execution is disabled on the API host and requires a separate isolated container worker configured via EXECUTION_SANDBOX_URL."
  }
];

export function FaqPage() {
  return (
    <div className="min-h-screen bg-[#07080d] text-[#f3f4f8]">
      <PublicNav />
      <div className="mx-auto max-w-4xl px-6 py-16 space-y-6">
        <div>
          <Badge tone="violet">FAQ</Badge>
          <h1 className="mt-4 text-3xl font-bold text-white">Frequently Asked Questions</h1>
        </div>
        <div className="space-y-4">
          {FAQS.map((f) => (
            <Card key={f.q}>
              <h2 className="text-base font-semibold text-white">{f.q}</h2>
              <p className="mt-2 text-sm text-zinc-400">{f.a}</p>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
