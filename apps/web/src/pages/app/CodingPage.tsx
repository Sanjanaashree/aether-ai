import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import Editor from "@monaco-editor/react";
import {
  Check,
  Code2,
  Eye,
  FileCode,
  Play,
  Plus,
  Save,
  ShieldAlert,
  Sparkles,
  Terminal,
  Trash2
} from "lucide-react";
import { apiRequest } from "../../lib/api";
import { useAppStore } from "../../store/useAppStore";
import { MarkdownRenderer } from "../../components/ui/MarkdownRenderer";
import { Badge, Button, Card, ConfigBanner } from "../../components/ui/Primitives";

interface ProjectFile {
  id: string;
  path: string;
  name: string;
  content: string;
  mimeType: string;
  version: number;
}

interface ProjectSummary {
  id: string;
  name: string;
  language?: string;
}

function detectLanguage(path: string): string {
  if (path.endsWith(".ts") || path.endsWith(".tsx")) return "typescript";
  if (path.endsWith(".js") || path.endsWith(".jsx")) return "javascript";
  if (path.endsWith(".json")) return "json";
  if (path.endsWith(".md")) return "markdown";
  if (path.endsWith(".html")) return "html";
  if (path.endsWith(".css")) return "css";
  if (path.endsWith(".py")) return "python";
  return "plaintext";
}

export function CodingPage() {
  const [searchParams] = useSearchParams();
  const { selectedProvider, selectedModel } = useAppStore();

  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [projectId, setProjectId] = useState<string>(searchParams.get("projectId") || "");
  const [files, setFiles] = useState<ProjectFile[]>([]);
  const [activeFile, setActiveFile] = useState<ProjectFile | null>(null);
  const [editorValue, setEditorValue] = useState("");
  const [newFilePath, setNewFilePath] = useState("");
  const [rightTab, setRightTab] = useState<"ai" | "preview" | "terminal">("ai");
  const [action, setAction] = useState<"generate" | "explain" | "debug" | "review" | "multi_file_edit">("generate");
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiResponse, setAiResponse] = useState("");
  const [proposedChanges, setProposedChanges] = useState<Array<{ path: string; content: string }>>([]);
  const [sandboxStatus, setSandboxStatus] = useState<{
    available: boolean;
    message: string;
  } | null>(null);
  const [execCommand, setExecCommand] = useState("node dist/index.js");
  const [execOutput, setExecOutput] = useState("");
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");

  async function loadProject(id: string) {
    const res = await apiRequest<{ project: ProjectSummary & { files: ProjectFile[] } }>(
      `/api/projects/${id}`
    );
    setFiles(res.project.files);
    const first = res.project.files[0] || null;
    setActiveFile(first);
    setEditorValue(first?.content || "");
  }

  useEffect(() => {
    Promise.all([
      apiRequest<{ projects: ProjectSummary[] }>("/api/projects"),
      apiRequest<{ available: boolean; message: string }>("/api/coding/sandbox-status")
    ])
      .then(([pRes, sbRes]) => {
        setProjects(pRes.projects);
        setSandboxStatus(sbRes);
        const initial = searchParams.get("projectId") || pRes.projects[0]?.id || "";
        if (initial) {
          setProjectId(initial);
          loadProject(initial);
        }
      })
      .catch(() => null);
  }, []);

  async function createQuickProject() {
    const res = await apiRequest<{ project: ProjectSummary & { files: ProjectFile[] } }>(
      "/api/projects",
      {
        method: "POST",
        body: JSON.stringify({ name: "Aether Studio App", language: "typescript" })
      }
    );
    setProjects((p) => [res.project, ...p]);
    setProjectId(res.project.id);
    setFiles(res.project.files);
    setActiveFile(res.project.files[0] || null);
    setEditorValue(res.project.files[0]?.content || "");
  }

  async function saveActiveFile() {
    if (!projectId || !activeFile) return;
    setBusy(true);
    try {
      await apiRequest(`/api/projects/${projectId}/files`, {
        method: "PUT",
        body: JSON.stringify({ path: activeFile.path, content: editorValue })
      });
      await loadProject(projectId);
      setStatusMsg(`Saved ${activeFile.path}`);
      setTimeout(() => setStatusMsg(""), 2000);
    } finally {
      setBusy(false);
    }
  }

  async function addNewFile() {
    if (!projectId || !newFilePath.trim()) return;
    await apiRequest(`/api/projects/${projectId}/files`, {
      method: "PUT",
      body: JSON.stringify({ path: newFilePath.trim(), content: "" })
    });
    setNewFilePath("");
    await loadProject(projectId);
  }

  async function runAiAssist(e: React.FormEvent) {
    e.preventDefault();
    if (!projectId || !aiPrompt.trim()) return;
    setBusy(true);
    setAiResponse("");
    setProposedChanges([]);
    try {
      const res = await apiRequest<{
        response: string;
        proposedChanges: Array<{ path: string; content: string }>;
      }>("/api/coding/assist", {
        method: "POST",
        body: JSON.stringify({
          projectId,
          action,
          prompt: aiPrompt,
          activeFilePath: activeFile?.path,
          provider: selectedProvider,
          model: selectedModel
        })
      });
      setAiResponse(res.response);
      setProposedChanges(res.proposedChanges || []);
    } catch (err) {
      setAiResponse(`Error: ${err instanceof Error ? err.message : "AI assist failed"}`);
    } finally {
      setBusy(false);
    }
  }

  async function applyProposedChanges() {
    if (!projectId || proposedChanges.length === 0) return;
    await apiRequest("/api/coding/apply", {
      method: "POST",
      body: JSON.stringify({ projectId, changes: proposedChanges })
    });
    setProposedChanges([]);
    await loadProject(projectId);
    setStatusMsg("Applied validated multi-file edits");
  }

  async function runExecution() {
    if (!projectId || !activeFile) return;
    const res = await apiRequest<{
      execution: { executed: boolean; message: string; stdout: string; stderr: string };
    }>("/api/coding/execute", {
      method: "POST",
      body: JSON.stringify({
        projectId,
        entryFile: activeFile.path,
        command: execCommand
      })
    });
    const ex = res.execution;
    setExecOutput(
      `${ex.message}\n${ex.stdout ? `STDOUT:\n${ex.stdout}\n` : ""}${
        ex.stderr ? `STDERR:\n${ex.stderr}` : ""
      }`
    );
  }

  return (
    <div className="flex h-[calc(100vh-5.5rem)] flex-col gap-3">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/8 bg-[#0b0d14] px-4 py-2.5">
        <div className="flex items-center gap-3">
          <Code2 className="h-5 w-5 text-cyan-400" />
          <select
            value={projectId}
            onChange={(e) => {
              setProjectId(e.target.value);
              loadProject(e.target.value);
            }}
            className="rounded-xl border border-white/10 bg-[#07080d] px-3 py-1.5 text-xs text-white"
          >
            {projects.length === 0 && <option value="">No projects</option>}
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <Button variant="secondary" size="sm" onClick={createQuickProject}>
            <Plus className="h-3.5 w-3.5" /> New Project
          </Button>
        </div>

        <div className="flex items-center gap-2">
          {statusMsg && <Badge tone="emerald">{statusMsg}</Badge>}
          <Badge tone={sandboxStatus?.available ? "emerald" : "amber"}>
            {sandboxStatus?.available ? "Sandbox Ready" : "Execution Sandbox Unconfigured"}
          </Badge>
          <Button size="sm" onClick={saveActiveFile} disabled={!activeFile || busy}>
            <Save className="h-3.5 w-3.5" /> Save File
          </Button>
        </div>
      </div>

      {/* 3-pane IDE */}
      <div className="grid flex-1 gap-3 lg:grid-cols-12 min-h-0">
        {/* File Explorer */}
        <Card className="lg:col-span-2 flex flex-col p-3 overflow-y-auto">
          <div className="text-xs font-semibold text-zinc-300 mb-2">Explorer</div>
          <div className="flex gap-1 mb-2">
            <input
              value={newFilePath}
              onChange={(e) => setNewFilePath(e.target.value)}
              placeholder="src/new.ts"
              className="w-full rounded-lg border border-white/10 bg-[#07080d] px-2 py-1 text-xs text-white"
            />
            <button
              onClick={addNewFile}
              className="rounded-lg bg-violet-600 px-2 text-xs text-white"
              title="Add file"
            >
              +
            </button>
          </div>
          <div className="space-y-1 flex-1 overflow-y-auto">
            {files.map((f) => (
              <div
                key={f.id}
                className={`group flex items-center justify-between rounded-lg px-2 py-1.5 text-xs cursor-pointer ${
                  activeFile?.id === f.id
                    ? "bg-violet-500/20 text-violet-200"
                    : "text-zinc-400 hover:bg-white/5 hover:text-white"
                }`}
                onClick={() => {
                  setActiveFile(f);
                  setEditorValue(f.content);
                }}
              >
                <span className="flex items-center gap-1.5 truncate">
                  <FileCode className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{f.path}</span>
                </span>
                <button
                  onClick={async (e) => {
                    e.stopPropagation();
                    await apiRequest(`/api/projects/${projectId}/files/${f.id}`, {
                      method: "DELETE"
                    });
                    await loadProject(projectId);
                  }}
                  className="hidden group-hover:inline text-zinc-500 hover:text-rose-400"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        </Card>

        {/* Monaco Editor */}
        <div className="lg:col-span-6 overflow-hidden rounded-2xl border border-white/8 bg-[#0e1018]">
          {activeFile ? (
            <Editor
              height="100%"
              theme="vs-dark"
              language={detectLanguage(activeFile.path)}
              value={editorValue}
              onChange={(val) => setEditorValue(val ?? "")}
              options={{
                minimap: { enabled: false },
                fontSize: 13,
                fontFamily: "JetBrains Mono, monospace",
                automaticLayout: true
              }}
            />
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-zinc-500">
              Create or select a project file to edit.
            </div>
          )}
        </div>

        {/* Right AI / Preview / Terminal */}
        <Card className="lg:col-span-4 flex flex-col p-3 min-h-0">
          <div className="flex gap-1 border-b border-white/8 pb-2 mb-3">
            <button
              onClick={() => setRightTab("ai")}
              className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs ${
                rightTab === "ai" ? "bg-violet-600 text-white" : "text-zinc-400"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" /> AI Copilot
            </button>
            <button
              onClick={() => setRightTab("preview")}
              className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs ${
                rightTab === "preview" ? "bg-violet-600 text-white" : "text-zinc-400"
              }`}
            >
              <Eye className="h-3.5 w-3.5" /> Preview
            </button>
            <button
              onClick={() => setRightTab("terminal")}
              className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs ${
                rightTab === "terminal" ? "bg-violet-600 text-white" : "text-zinc-400"
              }`}
            >
              <Terminal className="h-3.5 w-3.5" /> Sandbox
            </button>
          </div>

          {rightTab === "ai" && (
            <div className="flex flex-1 flex-col min-h-0">
              <form onSubmit={runAiAssist} className="space-y-2">
                <select
                  value={action}
                  onChange={(e) => setAction(e.target.value as typeof action)}
                  className="w-full rounded-xl border border-white/10 bg-[#07080d] px-2.5 py-1.5 text-xs text-white"
                >
                  <option value="generate">Generate Code</option>
                  <option value="explain">Explain Selected File</option>
                  <option value="debug">Debug & Error Analysis</option>
                  <option value="review">Security & Quality Review</option>
                  <option value="multi_file_edit">Propose Multi-File Edit</option>
                </select>
                <textarea
                  rows={3}
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder="Describe what to build, debug, or refactor..."
                  className="w-full rounded-xl border border-white/10 bg-[#07080d] p-2.5 text-xs text-white placeholder-zinc-500 focus:outline-none"
                />
                <Button type="submit" size="sm" disabled={busy || !projectId} className="w-full">
                  {busy ? "Analyzing Workspace..." : "Run Coding Assistant"}
                </Button>
              </form>

              {proposedChanges.length > 0 && (
                <div className="mt-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-xs">
                  <div className="font-medium text-emerald-200">
                    {proposedChanges.length} file edit(s) ready to apply
                  </div>
                  <Button size="sm" onClick={applyProposedChanges} className="mt-2 w-full">
                    <Check className="h-3.5 w-3.5" /> Apply Validated Changes
                  </Button>
                </div>
              )}

              <div className="mt-3 flex-1 overflow-y-auto text-xs">
                {aiResponse ? (
                  <MarkdownRenderer content={aiResponse} />
                ) : (
                  <p className="text-zinc-500">AI responses and code reviews appear here.</p>
                )}
              </div>
            </div>
          )}

          {rightTab === "preview" && (
            <div className="flex-1 overflow-y-auto rounded-xl border border-white/8 bg-[#07080d] p-3 text-xs">
              {activeFile?.path.endsWith(".html") ? (
                <iframe
                  title="HTML Preview"
                  sandbox=""
                  srcDoc={editorValue}
                  className="h-full w-full rounded bg-white"
                />
              ) : (
                <MarkdownRenderer content={editorValue} />
              )}
            </div>
          )}

          {rightTab === "terminal" && (
            <div className="flex flex-1 flex-col gap-2">
              {!sandboxStatus?.available && (
                <ConfigBanner
                  title="Isolated Execution Unavailable"
                  message="Arbitrary code execution is disabled on the Express API server for security. Configure EXECUTION_SANDBOX_URL to attach a containerized runner."
                />
              )}
              <div className="flex gap-2">
                <input
                  value={execCommand}
                  onChange={(e) => setExecCommand(e.target.value)}
                  className="flex-1 rounded-xl border border-white/10 bg-[#07080d] px-2.5 py-1.5 font-mono text-xs text-white"
                />
                <Button size="sm" onClick={runExecution} disabled={!activeFile}>
                  <Play className="h-3.5 w-3.5" /> Run
                </Button>
              </div>
              <pre className="flex-1 overflow-y-auto rounded-xl border border-white/8 bg-[#07080d] p-3 font-mono text-xs text-zinc-300 whitespace-pre-wrap">
                {execOutput || (
                  <span className="flex items-center gap-1.5 text-zinc-500">
                    <ShieldAlert className="h-3.5 w-3.5" /> Ready for sandboxed execution checks.
                  </span>
                )}
              </pre>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
