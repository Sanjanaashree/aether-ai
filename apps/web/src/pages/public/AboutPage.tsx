import React from "react";
import { PublicNav } from "../../components/layout/PublicNav";
import { Badge, Card } from "../../components/ui/Primitives";

export function AboutPage() {
  return (
    <div className="min-h-screen bg-[#07080d] text-[#f3f4f8]">
      <PublicNav />
      <div className="mx-auto max-w-4xl px-6 py-16 space-y-8">
        <div>
          <Badge tone="cyan">About AETHER AI</Badge>
          <h1 className="mt-4 text-3xl font-bold text-white sm:text-4xl">
            Built for Verifiable, Provider-Independent Intelligence
          </h1>
          <p className="mt-4 text-zinc-400 leading-relaxed">
            AETHER AI is an independent full-stack AI platform combining conversational reasoning,
            citation-backed research, creative generation, Monaco-powered software engineering, and
            approval-gated autonomous agents in a single unified system.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          <Card>
            <h2 className="text-base font-semibold text-white">No Silent Provider Switching</h2>
            <p className="mt-2 text-sm text-zinc-400">
              When you choose a specific model or provider, AETHER AI honors your selection strictly
              and reports real configuration state rather than masking failures or faking outputs.
            </p>
          </Card>
          <Card>
            <h2 className="text-base font-semibold text-white">Security-First Architecture</h2>
            <p className="mt-2 text-sm text-zinc-400">
              API keys never touch client code. Passwords use salted scrypt hashing, sessions are
              HMAC-signed HTTP-only cookies, and code execution is isolated from the Express host.
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}
