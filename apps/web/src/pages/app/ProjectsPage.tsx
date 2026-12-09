import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Code2, Download, FolderGit2, Plus, Trash2 } from "lucide-react";
import { apiRequest } from "../../lib/api";
import { Badge, Button, Card } from "../../components/ui/Primitives";

interface ProjectItem {
  id: string;
  name: string;
  description?: string | null;
  language?: string | null;
  version: number;
  updatedAt: string;
  _count?: { files: number; conversations: number; agentTasks: number };
}

export function ProjectsPage() {
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [language, setLanguage] = useState("typescript");
  const [creating, setCreating] = useState(false);

  async function loadProjects() {
    const res = await apiRequest<{ projects: ProjectItem[] }>("/api/projects");
    setProjects(res.projects);
  }

  useEffect(() => {
    loadProjects().catch(() => null);
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    try {
      await apiRequest("/api/projects", {
        method: "POST",
        body: JSON.stringify({ name, description, language })
      });
      setName("");
      setDescription("");
      await loadProjects();
    } finally {
      setCreating(false);
    }
  }

  async function handleExport(id: string, projName: string) {
    const data = await apiRequest(`/api/projects/${id}/export`);
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${projName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-export.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <FolderGit2 className="h-6 w-6 text-violet-400" /> Project Workspaces
        </h1>
        <p className="text-xs text-zinc-400">
          Isolated per-user project containers for files, versions, coding sessions, and agent runs.
        </p>
      </div>

      <Card glow>
        <form onSubmit={handleCreate} className="grid gap-3 md:grid-cols-4">
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Project name..."
            className="rounded-xl border border-white/10 bg-[#07080d] px-3 py-2 text-sm text-white"
          />
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Short description..."
            className="rounded-xl border border-white/10 bg-[#07080d] px-3 py-2 text-sm text-white"
          />
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="rounded-xl border border-white/10 bg-[#07080d] px-3 py-2 text-sm text-white"
          >
            <option value="typescript">TypeScript</option>
            <option value="javascript">JavaScript</option>
            <option value="python">Python</option>
            <option value="markdown">Docs / Markdown</option>
          </select>
          <Button type="submit" disabled={creating}>
            <Plus className="h-4 w-4" /> Create Project
          </Button>
        </form>
      </Card>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {projects.map((p) => (
          <Card key={p.id} className="flex flex-col justify-between space-y-4">
            <div>
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-base font-semibold text-white">{p.name}</h2>
                <Badge tone="cyan">v{p.version}</Badge>
              </div>
              <p className="mt-1 text-xs text-zinc-400">{p.description || "No description"}</p>
              <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-zinc-400">
                <Badge>{p.language || "ts"}</Badge>
                <span>{p._count?.files ?? 0} files</span>
                <span>{p._count?.agentTasks ?? 0} agent runs</span>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-white/8 pt-3">
              <Link to={`/coding?projectId=${p.id}`}>
                <Button size="sm" variant="secondary">
                  <Code2 className="h-3.5 w-3.5" /> Open IDE
                </Button>
              </Link>
              <div className="flex gap-1.5">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => handleExport(p.id, p.name)}
                  title="Export JSON"
                >
                  <Download className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={async () => {
                    await apiRequest(`/api/projects/${p.id}`, { method: "DELETE" });
                    loadProjects();
                  }}
                  title="Delete project"
                >
                  <Trash2 className="h-3.5 w-3.5 text-rose-400" />
                </Button>
              </div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
