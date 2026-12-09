import React from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, Cpu, Lock, Zap } from "lucide-react";
import { PublicNav } from "../../components/layout/PublicNav";
import { Badge, Button, Card } from "../../components/ui/Primitives";

const FEATURE_BLOCKS = [
  {
    badge: "Model Gateway",
    title: "Provider-Independent Intelligence Routing",
    points: [
      "Official Google Gemini & OpenAI SDK adapters",
      "Explicit model pinning — never silently switches providers",
      "Optional automatic task classification policy",
      "SSE token streaming, cost estimation, retry & timeout controls"
    ]
  },
  {
    badge: "Agent Orchestration",
    title: "Transparent Approval-Gated Execution",
    points: [
      "Objective → Analysis → Plan → Breakdown → Permission → Run → Validate",
      "Persistent task state: Pause, Resume, Cancel, and full ToolRun history",
      "Explicit user approval required for file writes and web lookups",
      "Never fabricates tool results when external providers are unconfigured"
    ]
  },
  {
    badge: "Coding & Projects",
    title: "Monaco IDE + Isolated Sandbox Architecture",
    points: [
      "Built-in Monaco code editor with project file tree and versioning",
      "AI code generation, explanation, debugging, review, and multi-file diffs",
      "Strict execution boundary: arbitrary user code never runs on the API host",
      "Supports remote containerized execution workers with resource caps"
    ]
  },
  {
    badge: "Research & Creative",
    title: "Grounded Synthesis & Content Production",
    points: [
      "Distinguishes retrieved search citations from AI-generated analysis",
      "Document and image attachment support in chat and research",
      "8 creative workflows plus provider-gated image generation",
      "One-click Markdown and JSON export across studios"
    ]
  }
];

export function FeaturesPage() {
  return (
    <div className="min-h-screen bg-[#07080d] text-[#f3f4f8]">
      <PublicNav />
      <div className="mx-auto max-w-6xl px-6 py-16">
        <div className="max-w-2xl">
          <Badge tone="cyan">Platform Capabilities</Badge>
          <h1 className="mt-4 text-3xl font-bold text-white sm:text-4xl">
            Engineered for Production AI Workflows
          </h1>
          <p className="mt-3 text-zinc-400">
            Every AETHER AI studio runs on a unified PostgreSQL persistence layer and audited REST + SSE APIs.
          </p>
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-2">
          {FEATURE_BLOCKS.map((block) => (
            <Card key={block.title} glow>
              <Badge tone="violet">{block.badge}</Badge>
              <h2 className="mt-3 text-xl font-semibold text-white">{block.title}</h2>
              <ul className="mt-4 space-y-2.5 text-sm text-zinc-300">
                {block.points.map((pt) => (
                  <li key={pt} className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>

        <div className="mt-12 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-violet-500/25 bg-violet-500/5 p-6">
          <div className="flex items-center gap-4">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-600/20 text-violet-300">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-semibold text-white">Ready to test the full stack?</h3>
              <p className="text-sm text-zinc-400">Create an account to access Chat, Research, Creative, Coding, and Agent studios.</p>
            </div>
          </div>
          <div className="flex gap-3">
            <Link to="/register">
              <Button>
                <Zap className="h-4 w-4" /> Create Account
              </Button>
            </Link>
            <Link to="/pricing">
              <Button variant="secondary">
                <Cpu className="h-4 w-4" /> View Plans
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
