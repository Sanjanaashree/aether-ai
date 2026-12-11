import React, { useEffect, useState } from "react";
import { GitBranch, Play, Plus, Trash2 } from "lucide-react";
import { apiRequest } from "../../lib/api";
import { useAppStore } from "../../store/useAppStore";
import { MarkdownRenderer } from "../../components/ui/MarkdownRenderer";
import { Badge, Button, Card } from "../../components/ui/Primitives";

interface WorkflowStep {
  id: string;
  title: string;
  promptTemplate: string;
  provider?: "gemini" | "openai";
  model?: string;
}

interface WorkflowRun {
  id: string;
  executedAt: string;
  input: string;
  status: string;
  outputs: Array<{ stepId: string; title: string; output: string }>;
}

interface WorkflowItem {
  id: string;
  name: string;
  description?: string | null;
  stepsJson: WorkflowStep[];
  runsJson?: WorkflowRun[];
  lastStatus?: string | null;
}

export function WorkflowsPage() {
  const { selectedProvider, selectedModel } = useAppStore();
  const [workflows, setWorkflows] = useState<WorkflowItem[]>([]);
  const [active, setActive] = useState<WorkflowItem | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [steps, setSteps] = useState<WorkflowStep[]>([
    { id: "s1", title: "Analyze Input", promptTemplate: "Analyze and structure key points from: {{input}}" },
    { id: "s2", title: "Produce Deliverable", promptTemplate: "Turn the analysis into an executive brief." }
  ]);
  const [runInput, setRunInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function loadWorkflows() {
    const res = await apiRequest<{ workflows: WorkflowItem[] }>("/api/workflows");
    setWorkflows(res.workflows);
    if (!active && res.workflows[0]) setActive(res.workflows[0]);
  }

  useEffect(() => {
    loadWorkflows().catch(() => null);
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await apiRequest<{ workflow: WorkflowItem }>("/api/workflows", {
        method: "POST",
        body: JSON.stringify({
          name,
          description,
          steps: steps.map((s) => ({ ...s, provider: selectedProvider, model: selectedModel }))
        })
      });
      setWorkflows((p) => [res.workflow, ...p]);
      setActive(res.workflow);
      setName("");
      setDescription("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create workflow.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRun(e: React.FormEvent) {
    e.preventDefault();
    if (!active || !runInput.trim()) return;
    setError("");
    setBusy(true);
    try {
      const res = await apiRequest<{ workflow: WorkflowItem }>(`/api/workflows/${active.id}/run`, {
        method: "POST",
        body: JSON.stringify({ input: runInput })
      });
      setWorkflows((p) => p.map((w) => (w.id === res.workflow.id ? res.workflow : w)));
      setActive(res.workflow);
      setRunInput("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Workflow run failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <GitBranch className="h-6 w-6 text-violet-400" /> Workflow Builder
        </h1>
        <p className="text-xs text-zinc-400">
          Chain sequential AI steps with persistent execution history.
        </p>
      </div>

      <Card glow>
        <form onSubmit={handleCreate} className="space-y-3">
          <div className="grid gap-3 md:grid-cols-2">
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Workflow name (e.g. Spec to Architecture Brief)"
              className="rounded-xl border border-white/10 bg-[#07080d] px-3 py-2 text-sm text-white"
            />
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Description..."
              className="rounded-xl border border-white/10 bg-[#07080d] px-3 py-2 text-sm text-white"
            />
          </div>

          <div className="space-y-2">
            {steps.map((s, idx) => (
              <div key={s.id} className="grid gap-2 md:grid-cols-12 items-center">
                <input
                  required
                  value={s.title}
                  onChange={(e) =>
                    setSteps((p) =>
                      p.map((x, i) => (i === idx ? { ...x, title: e.target.value } : x))
                    )
                  }
                  placeholder={`Step ${idx + 1} title`}
                  className="md:col-span-4 rounded-xl border border-white/10 bg-[#07080d] px-3 py-1.5 text-xs text-white"
                />
                <input
                  required
                  value={s.promptTemplate}
                  onChange={(e) =>
                    setSteps((p) =>
                      p.map((x, i) => (i === idx ? { ...x, promptTemplate: e.target.value } : x))
                    )
                  }
                  placeholder="Instruction template (use {{input}})"
                  className="md:col-span-7 rounded-xl border border-white/10 bg-[#07080d] px-3 py-1.5 text-xs text-white"
                />
                {steps.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setSteps((p) => p.filter((_, i) => i !== idx))}
                    className="text-zinc-500 hover:text-rose-400 justify-self-center"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>

          {error && <p className="text-xs text-rose-400">{error}</p>}

          <div className="flex items-center justify-between">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() =>
                setSteps((p) => [
                  ...p,
                  { id: `s${Date.now()}`, title: `Step ${p.length + 1}`, promptTemplate: "Refine: {{input}}" }
                ])
              }
            >
              <Plus className="h-3.5 w-3.5" /> Add Step
            </Button>
            <Button type="submit" disabled={busy}>
              Save Workflow
            </Button>
          </div>
        </form>
      </Card>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="space-y-2 max-h-[520px] overflow-y-auto">
          <h2 className="text-sm font-semibold text-white">Saved Workflows</h2>
          {workflows.length === 0 ? (
            <p className="text-xs text-zinc-500">No workflows saved yet.</p>
          ) : (
            workflows.map((w) => (
              <div
                key={w.id}
                onClick={() => setActive(w)}
                className={`cursor-pointer rounded-xl border p-3 text-xs ${
                  active?.id === w.id
                    ? "border-violet-500/40 bg-violet-500/10"
                    : "border-white/8 bg-white/5 hover:border-white/20"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-medium text-white truncate">{w.name}</span>
                  <button
                    onClick={async (e) => {
                      e.stopPropagation();
                      await apiRequest(`/api/workflows/${w.id}`, { method: "DELETE" });
                      setWorkflows((p) => p.filter((x) => x.id !== w.id));
                      if (active?.id === w.id) setActive(null);
                    }}
                    className="text-zinc-500 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="mt-1 flex items-center gap-2 text-[11px] text-zinc-400">
                  <span>{w.stepsJson.length} steps</span>
                  {w.lastStatus && <Badge tone="emerald">{w.lastStatus}</Badge>}
                </div>
              </div>
            ))
          )}
        </Card>

        <Card className="lg:col-span-2 space-y-4">
          {!active ? (
            <div className="py-16 text-center text-xs text-zinc-500">
              Select a workflow to execute it and review run history.
            </div>
          ) : (
            <>
              <div>
                <h2 className="text-base font-semibold text-white">{active.name}</h2>
                <p className="text-xs text-zinc-400">{active.description || "Sequential pipeline"}</p>
              </div>
              <form onSubmit={handleRun} className="space-y-2">
                <textarea
                  required
                  rows={2}
                  value={runInput}
                  onChange={(e) => setRunInput(e.target.value)}
                  placeholder="Enter workflow input..."
                  className="w-full rounded-xl border border-white/10 bg-[#07080d] p-3 text-xs text-white"
                />
                <Button type="submit" size="sm" disabled={busy}>
                  <Play className="h-3.5 w-3.5" /> {busy ? "Running Pipeline..." : "Execute Workflow"}
                </Button>
              </form>

              <div className="space-y-3 border-t border-white/8 pt-3 max-h-[340px] overflow-y-auto">
                <h3 className="text-xs font-semibold uppercase text-zinc-400">Execution History</h3>
                {(active.runsJson || []).length === 0 ? (
                  <p className="text-xs text-zinc-500">No executions yet.</p>
                ) : (
                  (active.runsJson || []).map((run) => (
                    <div key={run.id} className="rounded-xl border border-white/8 bg-[#090b12] p-3 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <Badge tone="emerald">{run.status}</Badge>
                        <span className="text-zinc-500">{new Date(run.executedAt).toLocaleString()}</span>
                      </div>
                      {run.outputs.map((o) => (
                        <div key={o.stepId} className="rounded-lg bg-white/5 p-2.5">
                          <div className="font-semibold text-cyan-300 mb-1">{o.title}</div>
                          <MarkdownRenderer content={o.output} />
                        </div>
                      ))}
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
