import React, { useEffect, useState } from "react";
import {
  Bot,
  CheckCircle2,
  Pause,
  Play,
  ShieldCheck,
  XCircle
} from "lucide-react";
import { apiRequest } from "../../lib/api";
import { useAppStore } from "../../store/useAppStore";
import { MarkdownRenderer } from "../../components/ui/MarkdownRenderer";
import { Badge, Button, Card } from "../../components/ui/Primitives";

interface AgentCatalogItem {
  id: string;
  slug: string;
  name: string;
  type: string;
  description: string;
  allowedTools: string[];
}

interface ToolRun {
  id: string;
  stepIndex: number;
  toolName: string;
  description: string;
  requiresApproval: boolean;
  status: string;
}

interface AgentTask {
  id: string;
  title: string;
  objective: string;
  status: string;
  provider: string;
  model: string;
  result?: string | null;
  error?: string | null;
  agent: { name: string; type: string };
  stepsJson?: Array<{
    index: number;
    title: string;
    description: string;
    toolName: string | null;
    status: string;
    output?: string;
  }>;
  toolRuns: ToolRun[];
}

export function AgentsPage() {
  const { selectedProvider, selectedModel } = useAppStore();
  const [catalog, setCatalog] = useState<AgentCatalogItem[]>([]);
  const [projects, setProjects] = useState<Array<{ id: string; name: string }>>([]);
  const [tasks, setTasks] = useState<AgentTask[]>([]);
  const [active, setActive] = useState<AgentTask | null>(null);

  const [agentSlug, setAgentSlug] = useState("planning-agent");
  const [title, setTitle] = useState("");
  const [objective, setObjective] = useState("");
  const [projectId, setProjectId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function loadAll() {
    const [catRes, taskRes, projRes] = await Promise.all([
      apiRequest<{ agents: AgentCatalogItem[] }>("/api/agents/catalog"),
      apiRequest<{ tasks: AgentTask[] }>("/api/agents/tasks"),
      apiRequest<{ projects: Array<{ id: string; name: string }> }>("/api/projects")
    ]);
    setCatalog(catRes.agents);
    setTasks(taskRes.tasks);
    setProjects(projRes.projects);
    if (catRes.agents[0] && !catRes.agents.some((a) => a.slug === agentSlug)) {
      setAgentSlug(catRes.agents[0].slug);
    }
    if (!active && taskRes.tasks[0]) setActive(taskRes.tasks[0]);
  }

  useEffect(() => {
    loadAll().catch(() => null);
  }, []);

  async function handleCreateTask(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await apiRequest<{ task: AgentTask }>("/api/agents/tasks", {
        method: "POST",
        body: JSON.stringify({
          agentSlug,
          title,
          objective,
          projectId: projectId || null,
          provider: selectedProvider,
          model: selectedModel
        })
      });
      setTasks((p) => [res.task, ...p]);
      setActive(res.task);
      setTitle("");
      setObjective("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to launch agent task.");
    } finally {
      setBusy(false);
    }
  }

  async function handleToolDecision(taskId: string, toolRunId: string, decision: "approve" | "reject") {
    setBusy(true);
    try {
      const res = await apiRequest<{ task: AgentTask }>(
        `/api/agents/tasks/${taskId}/tools/${toolRunId}`,
        {
          method: "POST",
          body: JSON.stringify({ decision })
        }
      );
      setTasks((p) => p.map((t) => (t.id === res.task.id ? res.task : t)));
      setActive(res.task);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleTaskAction(taskId: string, action: "pause" | "resume" | "cancel") {
    setBusy(true);
    try {
      const res = await apiRequest<{ task: AgentTask }>(`/api/agents/tasks/${taskId}/${action}`, {
        method: "POST"
      });
      setTasks((p) => p.map((t) => (t.id === res.task.id ? res.task : t)));
      setActive(res.task);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <Bot className="h-6 w-6 text-emerald-400" /> Agent Studio
        </h1>
        <p className="text-xs text-zinc-400">
          Objective → Analysis → Plan → Breakdown → Tool Permission → Execution → Validation
        </p>
      </div>

      {/* Launch Form */}
      <Card glow>
        <form onSubmit={handleCreateTask} className="space-y-3">
          <div className="grid gap-3 md:grid-cols-3">
            <select
              value={agentSlug}
              onChange={(e) => setAgentSlug(e.target.value)}
              className="rounded-xl border border-white/10 bg-[#07080d] px-3 py-2 text-sm text-white"
            >
              {(catalog.length > 0
                ? catalog
                : [
                    { slug: "research-agent", name: "Research Agent" },
                    { slug: "coding-agent", name: "Coding Agent" },
                    { slug: "debugging-agent", name: "Debugging Agent" },
                    { slug: "writing-agent", name: "Writing Agent" },
                    { slug: "planning-agent", name: "Planning Agent" },
                    { slug: "review-agent", name: "Review Agent" }
                  ]
              ).map((a) => (
                <option key={a.slug} value={a.slug}>
                  {a.name}
                </option>
              ))}
            </select>

            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Task title..."
              className="rounded-xl border border-white/10 bg-[#07080d] px-3 py-2 text-sm text-white"
            />

            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="rounded-xl border border-white/10 bg-[#07080d] px-3 py-2 text-sm text-white"
            >
              <option value="">No project attached</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  Project: {p.name}
                </option>
              ))}
            </select>
          </div>

          <textarea
            required
            rows={3}
            value={objective}
            onChange={(e) => setObjective(e.target.value)}
            placeholder="Define the agent objective and expected deliverable..."
            className="w-full rounded-xl border border-white/10 bg-[#07080d] p-3 text-sm text-white placeholder-zinc-500"
          />

          {error && <p className="text-xs text-rose-400">{error}</p>}

          <div className="flex justify-end">
            <Button type="submit" disabled={busy}>
              {busy ? "Orchestrating..." : "Launch Agent Task"}
            </Button>
          </div>
        </form>
      </Card>

      {/* Task List & Execution Inspector */}
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="space-y-2 max-h-[560px] overflow-y-auto">
          <h2 className="text-sm font-semibold text-white">Task Queue & History</h2>
          {tasks.length === 0 ? (
            <p className="text-xs text-zinc-500">No agent tasks launched yet.</p>
          ) : (
            tasks.map((t) => (
              <div
                key={t.id}
                onClick={() => setActive(t)}
                className={`cursor-pointer rounded-xl border p-3 text-xs ${
                  active?.id === t.id
                    ? "border-violet-500/40 bg-violet-500/10"
                    : "border-white/8 bg-white/5 hover:border-white/20"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-white truncate">{t.title}</span>
                  <Badge
                    tone={
                      t.status === "COMPLETED"
                        ? "emerald"
                        : t.status === "AWAITING_APPROVAL"
                        ? "amber"
                        : t.status === "CANCELLED" || t.status === "FAILED"
                        ? "rose"
                        : "cyan"
                    }
                  >
                    {t.status}
                  </Badge>
                </div>
                <div className="mt-1 text-[11px] text-zinc-400">
                  {t.agent?.name} • {t.model}
                </div>
              </div>
            ))
          )}
        </Card>

        <Card className="lg:col-span-2 space-y-4">
          {!active ? (
            <div className="py-16 text-center text-xs text-zinc-500">
              Select an agent task to inspect steps, tool permissions, and results.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 pb-3">
                <div>
                  <h2 className="text-base font-semibold text-white">{active.title}</h2>
                  <p className="text-xs text-zinc-400">{active.objective}</p>
                </div>
                <div className="flex gap-2">
                  {active.status === "RUNNING" && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleTaskAction(active.id, "pause")}
                    >
                      <Pause className="h-3.5 w-3.5" /> Pause
                    </Button>
                  )}
                  {active.status === "PAUSED" && (
                    <Button size="sm" onClick={() => handleTaskAction(active.id, "resume")}>
                      <Play className="h-3.5 w-3.5" /> Resume
                    </Button>
                  )}
                  {!["COMPLETED", "CANCELLED"].includes(active.status) && (
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => handleTaskAction(active.id, "cancel")}
                    >
                      <XCircle className="h-3.5 w-3.5" /> Cancel
                    </Button>
                  )}
                </div>
              </div>

              {/* Approval Gates */}
              {active.toolRuns?.some((tr) => tr.status === "PENDING_APPROVAL") && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-200">
                    <ShieldCheck className="h-4 w-4" /> Explicit User Approval Required
                  </div>
                  {active.toolRuns
                    .filter((tr) => tr.status === "PENDING_APPROVAL")
                    .map((tr) => (
                      <div
                        key={tr.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-black/30 p-2.5 text-xs"
                      >
                        <div>
                          <span className="font-mono text-cyan-300">{tr.toolName}</span>
                          <p className="text-zinc-300">{tr.description}</p>
                        </div>
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            disabled={busy}
                            onClick={() => handleToolDecision(active.id, tr.id, "approve")}
                          >
                            Approve & Run
                          </Button>
                          <Button
                            variant="danger"
                            size="sm"
                            disabled={busy}
                            onClick={() => handleToolDecision(active.id, tr.id, "reject")}
                          >
                            Reject
                          </Button>
                        </div>
                      </div>
                    ))}
                </div>
              )}

              {/* Steps */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Execution Steps
                </h3>
                {(active.stepsJson || []).map((st) => (
                  <div
                    key={st.index}
                    className="rounded-xl border border-white/8 bg-[#090b12] p-3 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-white flex items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5 text-violet-400" />
                        {st.index + 1}. {st.title}
                      </span>
                      <Badge tone={st.status === "completed" ? "emerald" : "neutral"}>
                        {st.status}
                      </Badge>
                    </div>
                    <p className="mt-1 text-zinc-400">{st.description}</p>
                    {st.output && (
                      <div className="mt-2 rounded-lg bg-white/5 p-2 text-zinc-300">
                        {st.output}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {active.result && (
                <div className="border-t border-white/8 pt-4">
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
                    Validated Final Output
                  </h3>
                  <MarkdownRenderer content={active.result} />
                </div>
              )}
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
