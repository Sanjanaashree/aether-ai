import React from "react";
import { Link } from "react-router-dom";
import { Check } from "lucide-react";
import { PublicNav } from "../../components/layout/PublicNav";
import { Badge, Button, Card } from "../../components/ui/Primitives";

const TIERS = [
  {
    name: "Free Workspace",
    price: "$0",
    period: "/month",
    badge: "Starter",
    tokens: "250,000 tokens / month",
    features: [
      "AI Chat with Gemini & OpenAI",
      "Up to 5 Project Workspaces",
      "Research Lab & Creative Studio",
      "Coding Studio with Monaco Editor"
    ],
    highlight: false
  },
  {
    name: "Pro Intelligence",
    price: "$24",
    period: "/month",
    badge: "Most Popular",
    tokens: "5,000,000 tokens / month",
    features: [
      "Priority Model Gateway routing",
      "Unlimited Projects & File Library",
      "Autonomous Agent Studio workflows",
      "Image Generation & Web Search integrations"
    ],
    highlight: true
  },
  {
    name: "Enterprise",
    price: "Custom",
    period: "",
    badge: "Dedicated",
    tokens: "Custom quotas & SLA",
    features: [
      "Dedicated isolated code execution workers",
      "Admin Audit Logs & RBAC governance",
      "S3-compatible object storage",
      "Custom provider endpoints & compliance"
    ],
    highlight: false
  }
];

export function PricingPage() {
  return (
    <div className="min-h-screen bg-[#07080d] text-[#f3f4f8]">
      <PublicNav />
      <div className="mx-auto max-w-6xl px-6 py-16">
        <div className="text-center max-w-2xl mx-auto">
          <Badge tone="violet">Transparent Plans</Badge>
          <h1 className="mt-4 text-3xl font-bold text-white sm:text-4xl">
            Scale Intelligence With Predictable Usage
          </h1>
          <p className="mt-3 text-zinc-400">
            Every workspace includes real-time token tracking and per-request cost visibility.
          </p>
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {TIERS.map((t) => (
            <Card key={t.name} glow={t.highlight} className="flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-semibold text-white">{t.name}</h2>
                  <Badge tone={t.highlight ? "violet" : "neutral"}>{t.badge}</Badge>
                </div>
                <div className="mt-4 flex items-baseline gap-1">
                  <span className="text-3xl font-bold text-white">{t.price}</span>
                  <span className="text-sm text-zinc-400">{t.period}</span>
                </div>
                <p className="mt-2 text-xs font-medium text-cyan-400">{t.tokens}</p>
                <ul className="mt-6 space-y-2.5 text-sm text-zinc-300">
                  {t.features.map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-4 w-4 text-violet-400 shrink-0" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <Link to="/register" className="mt-8 block">
                <Button variant={t.highlight ? "primary" : "secondary"} className="w-full">
                  Get Started
                </Button>
              </Link>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
