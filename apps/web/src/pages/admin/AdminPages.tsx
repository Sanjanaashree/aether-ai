import React, { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import { Activity, Cpu, FileText, Shield, Users } from "lucide-react";
import { apiRequest } from "../../lib/api";
import { Badge, Button, Card } from "../../components/ui/Primitives";

type AdminTab = "overview" | "users" | "usage" | "models" | "logs";

export function AdminPage({ tab }: { tab: AdminTab }) {
  const [overview, setOverview] = useState<{
    metrics: {
      totalUsers: number;
      activeUsers: number;
      totalRequests: number;
      failedRequests: number;
      totalTokens: number;
      estimatedCostUsd: number;
    };
    agentStats: Array<{ status: string; _count: { id: number } }>;
    providerHealth: Record<string, { configured: boolean; healthy: boolean; message: string }>;
    databaseHealth: { ok: boolean; error?: string };
  } | null>(null);

  const [users, setUsers] = useState<
    Array<{
      id: string;
      email: string;
      name: string;
      role: "USER" | "ADMIN";
      status: "ACTIVE" | "SUSPENDED";
      _count: { conversations: number; projects: number; modelUsages: number };
    }>
  >([]);

  const [usage, setUsage] = useState<{
    byProvider: Array<{
      provider: string;
      model: string;
      _count: { id: number };
      _sum: { totalTokens: number | null; estimatedCost: number | null };
    }>;
  } | null>(null);

  const [models, setModels] = useState<
    Array<{ id: string; provider: string; displayName: string; configured: boolean }>
  >([]);

  const [logs, setLogs] = useState<
    Array<{
      id: string;
      action: string;
      resource: string;
      ipAddress?: string;
      createdAt: string;
      user?: { email: string } | null;
    }>
  >([]);

  async function loadTab() {
    if (tab === "overview") {
      setOverview(await apiRequest("/api/admin/overview"));
    } else if (tab === "users") {
      const res = await apiRequest<{ users: typeof users }>("/api/admin/users");
      setUsers(res.users);
    } else if (tab === "usage") {
      setUsage(await apiRequest("/api/admin/usage"));
    } else if (tab === "models") {
      const res = await apiRequest<{ models: typeof models }>("/api/admin/models");
      setModels(res.models);
    } else if (tab === "logs") {
      const res = await apiRequest<{ logs: typeof logs }>("/api/admin/logs");
      setLogs(res.logs);
    }
  }

  useEffect(() => {
    loadTab().catch(() => null);
  }, [tab]);

  async function toggleUserStatus(u: (typeof users)[number]) {
    await apiRequest(`/api/admin/users/${u.id}`, {
      method: "PATCH",
      body: JSON.stringify({ status: u.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE" })
    });
    loadTab();
  }

  const navLinks = [
    { to: "/admin", label: "Overview", icon: Shield, end: true },
    { to: "/admin/users", label: "Users", icon: Users },
    { to: "/admin/usage", label: "Usage & Costs", icon: Activity },
    { to: "/admin/models", label: "Models", icon: Cpu },
    { to: "/admin/logs", label: "Audit Logs", icon: FileText }
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Shield className="h-6 w-6 text-cyan-400" /> Admin Control Plane
          </h1>
          <p className="text-xs text-zinc-400">
            Platform telemetry, RBAC governance, provider health, and security audit logs.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-white/8 pb-3">
        {navLinks.map((n) => {
          const Icon = n.icon;
          return (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) =>
                `flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium border ${
                  isActive
                    ? "bg-cyan-500/15 text-cyan-200 border-cyan-500/35"
                    : "bg-[#0e1018] text-zinc-400 border-white/8 hover:text-white"
                }`
              }
            >
              <Icon className="h-3.5 w-3.5" /> {n.label}
            </NavLink>
          );
        })}
      </div>

      {tab === "overview" && overview && (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <div className="text-xs text-zinc-400">Total Users</div>
              <div className="mt-1 text-2xl font-bold text-white">{overview.metrics.totalUsers}</div>
              <div className="mt-1 text-[11px] text-cyan-400">
                {overview.metrics.activeUsers} active (24h)
              </div>
            </Card>
            <Card>
              <div className="text-xs text-zinc-400">AI Requests</div>
              <div className="mt-1 text-2xl font-bold text-white">
                {overview.metrics.totalRequests}
              </div>
              <div className="mt-1 text-[11px] text-rose-400">
                {overview.metrics.failedRequests} failed
              </div>
            </Card>
            <Card>
              <div className="text-xs text-zinc-400">Token Consumption</div>
              <div className="mt-1 text-2xl font-bold text-white">
                {overview.metrics.totalTokens.toLocaleString()}
              </div>
              <div className="mt-1 text-[11px] text-zinc-400">All providers</div>
            </Card>
            <Card>
              <div className="text-xs text-zinc-400">Estimated API Cost</div>
              <div className="mt-1 text-2xl font-bold text-cyan-300">
                ${overview.metrics.estimatedCostUsd.toFixed(4)}
              </div>
              <div className="mt-1 text-[11px] text-emerald-400">
                DB: {overview.databaseHealth.ok ? "Connected" : "Degraded"}
              </div>
            </Card>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <h2 className="text-sm font-semibold text-white mb-3">Provider Health</h2>
              <div className="space-y-2 text-xs">
                {Object.entries(overview.providerHealth).map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between rounded-xl bg-white/5 p-3">
                    <div>
                      <div className="font-semibold uppercase text-white">{k}</div>
                      <div className="text-zinc-400">{v.message}</div>
                    </div>
                    <Badge tone={v.healthy ? "emerald" : "amber"}>
                      {v.healthy ? "Healthy" : "Unconfigured"}
                    </Badge>
                  </div>
                ))}
              </div>
            </Card>

            <Card>
              <h2 className="text-sm font-semibold text-white mb-3">Agent Task Statistics</h2>
              <div className="space-y-2 text-xs">
                {overview.agentStats.length === 0 ? (
                  <p className="text-zinc-500">No agent tasks recorded yet.</p>
                ) : (
                  overview.agentStats.map((s) => (
                    <div key={s.status} className="flex items-center justify-between rounded-xl bg-white/5 px-3 py-2">
                      <span className="text-zinc-200">{s.status}</span>
                      <Badge tone="violet">{s._count.id}</Badge>
                    </div>
                  ))
                )}
              </div>
            </Card>
          </div>
        </div>
      )}

      {tab === "users" && (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-zinc-400">
                <tr>
                  <th className="py-2 pr-4">User</th>
                  <th className="py-2 pr-4">Role</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 pr-4">Activity</th>
                  <th className="py-2">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2.5 pr-4">
                      <div className="font-medium text-white">{u.name}</div>
                      <div className="text-zinc-400">{u.email}</div>
                    </td>
                    <td className="py-2.5 pr-4">
                      <Badge tone={u.role === "ADMIN" ? "cyan" : "neutral"}>{u.role}</Badge>
                    </td>
                    <td className="py-2.5 pr-4">
                      <Badge tone={u.status === "ACTIVE" ? "emerald" : "rose"}>{u.status}</Badge>
                    </td>
                    <td className="py-2.5 pr-4 text-zinc-400">
                      {u._count.conversations} chats • {u._count.projects} projects
                    </td>
                    <td className="py-2.5">
                      <Button size="sm" variant="secondary" onClick={() => toggleUserStatus(u)}>
                        {u.status === "ACTIVE" ? "Suspend" : "Activate"}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === "usage" && usage && (
        <Card>
          <h2 className="text-sm font-semibold text-white mb-3">Provider & Model Breakdown</h2>
          <div className="space-y-2 text-xs">
            {usage.byProvider.length === 0 ? (
              <p className="text-zinc-500">No model usage recorded yet.</p>
            ) : (
              usage.byProvider.map((row) => (
                <div
                  key={`${row.provider}-${row.model}`}
                  className="flex items-center justify-between rounded-xl bg-white/5 px-3 py-2.5"
                >
                  <div>
                    <span className="font-semibold text-white">{row.model}</span>{" "}
                    <span className="text-zinc-400">({row.provider})</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span>{row._count.id} reqs</span>
                    <span>{(row._sum.totalTokens ?? 0).toLocaleString()} tokens</span>
                    <Badge tone="cyan">${(row._sum.estimatedCost ?? 0).toFixed(4)}</Badge>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
      )}

      {tab === "models" && (
        <div className="grid gap-4 md:grid-cols-3">
          {models.map((m) => (
            <Card key={m.id}>
              <div className="flex items-center justify-between">
                <span className="font-semibold text-white text-sm">{m.displayName}</span>
                <Badge tone={m.configured ? "emerald" : "amber"}>
                  {m.configured ? "Active" : "Unconfigured"}
                </Badge>
              </div>
              <div className="mt-1 text-xs text-zinc-400">
                {m.provider} • {m.id}
              </div>
            </Card>
          ))}
        </div>
      )}

      {tab === "logs" && (
        <Card>
          <div className="space-y-2 text-xs">
            {logs.length === 0 ? (
              <p className="text-zinc-500">No audit log events recorded yet.</p>
            ) : (
              logs.map((l) => (
                <div key={l.id} className="flex items-center justify-between rounded-xl bg-white/5 px-3 py-2">
                  <div>
                    <span className="font-mono text-cyan-300">{l.action}</span>{" "}
                    <span className="text-zinc-400">on {l.resource}</span>
                    {l.user?.email && <span className="text-zinc-500"> by {l.user.email}</span>}
                  </div>
                  <span className="text-zinc-500">
                    {new Date(l.createdAt).toLocaleString()}
                  </span>
                </div>
              ))
            )}
          </div>
        </Card>
      )}
    </div>
  );
}
