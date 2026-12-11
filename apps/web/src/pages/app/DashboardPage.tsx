import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Bot,
  Code2,
  Cpu,
  FolderGit2,
  MessagesSquare,
  Microscope,
  Send,
  Sparkles
} from "lucide-react";
import { apiRequest } from "../../lib/api";
import { useAppStore } from "../../store/useAppStore";
import { useAuthStore } from "../../store/useAuthStore";
import { Badge, Button, Card } from "../../components/ui/Primitives";

export function DashboardPage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const { models, selectedProvider, selectedModel } = useAppStore();

  const [prompt, setPrompt] = useState("");
  const [conversations, setConversations] = useState<Array<{ id: string; title: string; model: string; updatedAt: string }>>([]);
  const [projects, setProjects] = useState<Array<{ id: string; name: string; language: string; updatedAt: string }>>([]);
  const [tasks, setTasks] = useState<Array<{ id: string; title: string; status: string; agent?: { name: string } }>>([]);
  const [documents, setDocuments] = useState<Array<{ id: string; title: string; filename: string; sourceModule: string }>>([]);

  useEffect(() => {
    Promise.all([
      apiRequest<{ conversations: typeof conversations }>("/api/conversations").catch(() => ({ conversations: [] })),
      apiRequest<{ projects: typeof projects }>("/api/projects").catch(() => ({ projects: [] })),
      apiRequest<{ tasks: typeof tasks }>("/api/agents/tasks").catch(() => ({ tasks: [] })),
      apiRequest<{ documents: typeof documents }>("/api/creative/documents").catch(() => ({ documents: [] }))
    ]).then(([c, p, t, d]) => {
      setConversations(c.conversations.slice(0, 5));
      setProjects(p.projects.slice(0, 4));
      setTasks(t.tasks.slice(0, 4));
      setDocuments(d.documents.slice(0, 4));
    });
  }, []);

  async function handleQuickLaunch(e: React.FormEvent) {
    e.preventDefault();
    if (!prompt.trim()) return;
    try {
      const res = await apiRequest<{ conversation: { id: string } }>("/api/conversations", {
        method: "POST",
        body: JSON.stringify({
          title: prompt.trim().slice(0, 60),
          provider: selectedProvider,
          model: selectedModel
        })
      });
      navigate(`/chat?id=${res.conversation.id}&prompt=${encodeURIComponent(prompt.trim())}`);
    } catch {
      navigate("/chat");
    }
  }

  const quickActions = [
    { to: "/chat", title: "AI Chat", desc: "Multimodal streaming conversations", icon: MessagesSquare, tone: "violet" as const },
    { to: "/research", title: "Research Lab", desc: "Verified citations & synthesis", icon: Microscope, tone: "cyan" as const },
    { to: "/creative", title: "Creative Studio", desc: "Articles, docs & visual assets", icon: Sparkles, tone: "violet" as const },
    { to: "/coding", title: "Coding Studio", desc: "Monaco IDE & AI code assistant", icon: Code2, tone: "cyan" as const },
    { to: "/agents", title: "Agent Studio", desc: "Approval-gated task automation", icon: Bot, tone: "emerald" as const },
    { to: "/projects", title: "Projects", desc: "Files, versions & exports", icon: FolderGit2, tone: "neutral" as const }
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Welcome & Composer */}
      <Card glow className="relative overflow-hidden">
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div>
            <Badge tone="violet">AETHER Command Center</Badge>
            <h1 className="mt-2 text-2xl font-bold text-white">
              Welcome back, {user?.name || "Architect"}
            </h1>
            <p className="text-sm text-zinc-400">
              One Intelligence. Infinite Possibilities. Active model:{" "}
              <span className="text-cyan-300 font-medium">{selectedModel}</span>
            </p>
          </div>
          <Link to="/models">
            <Button variant="secondary" size="sm">
              <Cpu className="h-3.5 w-3.5" /> Model Gateway
            </Button>
          </Link>
        </div>

        <form onSubmit={handleQuickLaunch} className="mt-5">
          <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#07080d] p-3 focus-within:border-violet-500/60">
            <textarea
              rows={2}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Ask AETHER AI anything, start a codebase analysis, or draft a plan..."
              className="w-full resize-none bg-transparent text-sm text-white placeholder-zinc-500 focus:outline-none"
            />
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-zinc-500">
                Press Launch to open a persistent streaming session
              </span>
              <Button type="submit" size="sm" disabled={!prompt.trim()}>
                <Send className="h-3.5 w-3.5" /> Launch Chat
              </Button>
            </div>
          </div>
        </form>
      </Card>

      {/* Quick Action Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {quickActions.map((a) => {
          const Icon = a.icon;
          return (
            <Link key={a.to} to={a.to}>
              <Card className="h-full hover:border-violet-500/40 transition-all group">
                <div className="flex items-center justify-between">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300">
                    <Icon className="h-4.5 w-4.5" />
                  </div>
                  <ArrowRight className="h-4 w-4 text-zinc-500 group-hover:text-white transition-colors" />
                </div>
                <h2 className="mt-3 text-sm font-semibold text-white">{a.title}</h2>
                <p className="mt-1 text-xs text-zinc-400">{a.desc}</p>
              </Card>
            </Link>
          );
        })}
      </div>

      {/* Activity Grid */}
      <div className="grid gap-5 lg:grid-cols-3">
        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">Recent Conversations</h3>
            <Link to="/history" className="text-xs text-violet-400 hover:underline">
              View all
            </Link>
          </div>
          <div className="space-y-2">
            {conversations.length === 0 ? (
              <p className="text-xs text-zinc-500">No conversations yet.</p>
            ) : (
              conversations.map((c) => (
                <Link
                  key={c.id}
                  to={`/chat?id=${c.id}`}
                  className="block rounded-xl bg-white/5 px-3 py-2 text-xs hover:bg-white/10 transition-colors"
                >
                  <div className="truncate font-medium text-zinc-200">{c.title}</div>
                  <div className="mt-0.5 text-[11px] text-zinc-500">{c.model}</div>
                </Link>
              ))
            )}
          </div>
        </Card>

        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">Recent Projects</h3>
            <Link to="/projects" className="text-xs text-violet-400 hover:underline">
              Manage
            </Link>
          </div>
          <div className="space-y-2">
            {projects.length === 0 ? (
              <p className="text-xs text-zinc-500">No projects created yet.</p>
            ) : (
              projects.map((p) => (
                <Link
                  key={p.id}
                  to={`/coding?projectId=${p.id}`}
                  className="flex items-center justify-between rounded-xl bg-white/5 px-3 py-2 text-xs hover:bg-white/10"
                >
                  <span className="truncate font-medium text-zinc-200">{p.name}</span>
                  <Badge tone="cyan">{p.language || "ts"}</Badge>
                </Link>
              ))
            )}
          </div>
        </Card>

        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">Agent Activity & Models</h3>
            <Link to="/agents" className="text-xs text-violet-400 hover:underline">
              Studio
            </Link>
          </div>
          <div className="space-y-2">
            {tasks.map((t) => (
              <div key={t.id} className="flex items-center justify-between rounded-xl bg-white/5 px-3 py-2 text-xs">
                <span className="truncate text-zinc-200">{t.title}</span>
                <Badge tone={t.status === "COMPLETED" ? "emerald" : "amber"}>{t.status}</Badge>
              </div>
            ))}
            <div className="pt-2 border-t border-white/8 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-zinc-300">
                <span>Recent Generated Files</span>
                <Link to="/documents" className="text-violet-400 hover:underline">All</Link>
              </div>
              {documents.length === 0 ? (
                <p className="text-xs text-zinc-500">No generated files yet.</p>
              ) : (
                documents.map((d) => (
                  <Link
                    key={d.id}
                    to="/documents"
                    className="flex items-center justify-between rounded-lg bg-white/5 px-2.5 py-1.5 text-xs hover:bg-white/10"
                  >
                    <span className="truncate text-zinc-200">{d.title}</span>
                    <Badge tone="cyan">{d.sourceModule}</Badge>
                  </Link>
                ))
              )}
            </div>
            <div className="pt-2 border-t border-white/8 space-y-1.5">
              {models.slice(0, 4).map((m) => (
                <div key={m.id} className="flex items-center justify-between text-xs">
                  <span className="text-zinc-400">{m.displayName}</span>
                  <Badge tone={m.configured ? "emerald" : "amber"}>
                    {m.configured ? "Active" : "Unconfigured"}
                  </Badge>
                </div>
              ))}
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
