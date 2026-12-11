import React from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Bot,
  Code2,
  Cpu,
  FolderGit2,
  MessagesSquare,
  Microscope,
  ShieldCheck,
  Sparkles
} from "lucide-react";
import { PublicNav } from "../../components/layout/PublicNav";
import { Badge, Button, Card } from "../../components/ui/Primitives";

const MODULES = [
  {
    icon: MessagesSquare,
    title: "AETHER AI Chat",
    desc: "Stream responses from Gemini and OpenAI with multimodal vision, file attachments, prompt editing, and persistent threads."
  },
  {
    icon: Microscope,
    title: "Research Lab",
    desc: "Structured research planning, verified web citations, document synthesis, and comparison matrices with strict fact separation."
  },
  {
    icon: Sparkles,
    title: "Creative Studio",
    desc: "Generate articles, blogs, translations, social campaigns, presentation outlines, and provider-backed visual assets."
  },
  {
    icon: Code2,
    title: "Coding Studio",
    desc: "Monaco IDE workspace with project explorer, AI code generation, debugging, multi-file diffs, and isolated execution boundaries."
  },
  {
    icon: Bot,
    title: "Agent Studio",
    desc: "Task-oriented autonomous agents with step-by-step plans, persistent execution state, and human approval gates for sensitive tools."
  },
  {
    icon: FolderGit2,
    title: "Project Workspace",
    desc: "Organize files, versions, conversations, creative drafts, and agent workflows inside isolated per-user workspaces."
  }
];

export function LandingPage() {
  return (
    <div className="min-h-screen bg-[#07080d] text-[#f3f4f8]">
      <PublicNav />

      {/* Hero */}
      <section className="relative overflow-hidden px-6 pt-20 pb-24">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(139,92,246,0.18),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(34,211,238,0.12),transparent_50%)]" />
        <div className="relative mx-auto max-w-5xl text-center">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="inline-flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/10 px-4 py-1 text-xs font-medium text-violet-200"
          >
            <Cpu className="h-3.5 w-3.5 text-cyan-400" />
            Independent Multi-Provider AI Platform
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.08 }}
            className="mt-6 text-4xl font-bold tracking-tight text-white sm:text-6xl"
          >
            One Intelligence.{" "}
            <span className="bg-gradient-to-r from-violet-400 via-indigo-300 to-cyan-300 bg-clip-text text-transparent">
              Infinite Possibilities.
            </span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.16 }}
            className="mx-auto mt-6 max-w-2xl text-base text-zinc-400 sm:text-lg"
          >
            AETHER AI unifies conversational intelligence, deep research, creative production,
            agentic software engineering, and full observability behind one secure Model Gateway.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.24 }}
            className="mt-9 flex flex-wrap items-center justify-center gap-4"
          >
            <Link to="/register">
              <Button size="lg">
                Launch Workspace <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link to="/features">
              <Button variant="secondary" size="lg">
                Explore Architecture
              </Button>
            </Link>
          </motion.div>
        </div>
      </section>

      {/* Modules Grid */}
      <section className="mx-auto max-w-7xl px-6 pb-24">
        <div className="mb-10 flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
          <div>
            <Badge tone="violet">Unified Ecosystem</Badge>
            <h2 className="mt-3 text-2xl font-semibold text-white sm:text-3xl">
              Six Specialized AI Studios, One Gateway
            </h2>
          </div>
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <ShieldCheck className="h-4 w-4 text-cyan-400" />
            Server-side key isolation, RBAC, and audit logging built in.
          </div>
        </div>

        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {MODULES.map((m) => {
            const Icon = m.icon;
            return (
              <Card key={m.title} className="hover:border-violet-500/35 transition-colors">
                <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300 border border-violet-500/25">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="text-base font-semibold text-white">{m.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-400">{m.desc}</p>
              </Card>
            );
          })}
        </div>
      </section>

      <footer className="border-t border-white/8 py-8 text-center text-xs text-zinc-500">
        <div>AETHER AI — Independent Full-Stack AI Workspace. Official Gemini & OpenAI SDK Gateway.</div>
        <div className="mt-2 flex items-center justify-center gap-4 text-zinc-400">
          <Link to="/features" className="hover:text-white">Features</Link>
          <Link to="/pricing" className="hover:text-white">Pricing</Link>
          <Link to="/faq" className="hover:text-white">FAQ</Link>
          <Link to="/contact" className="hover:text-white">Contact</Link>
          <Link to="/terms" className="hover:text-white">Terms</Link>
          <Link to="/privacy" className="hover:text-white">Privacy</Link>
        </div>
      </footer>
    </div>
  );
}
