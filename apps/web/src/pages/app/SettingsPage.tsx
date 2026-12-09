import React, { useEffect, useState } from "react";
import { Settings } from "lucide-react";
import { apiRequest } from "../../lib/api";
import { useAuthStore } from "../../store/useAuthStore";
import { Badge, Button, Card } from "../../components/ui/Primitives";

export function SettingsPage() {
  const { user, fetchMe } = useAuthStore();
  const [name, setName] = useState(user?.name || "");
  const [defaultProvider, setDefaultProvider] = useState<"gemini" | "openai">(
    user?.preferences?.defaultProvider || "gemini"
  );
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [sessions, setSessions] = useState<
    Array<{ id: string; userAgent?: string; ipAddress?: string; createdAt: string }>
  >([]);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    apiRequest<{ sessions: typeof sessions }>("/api/settings/sessions")
      .then((res) => setSessions(res.sessions))
      .catch(() => null);
  }, []);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    setErr("");
    try {
      await apiRequest("/api/settings/profile", {
        method: "PATCH",
        body: JSON.stringify({ name, preferences: { defaultProvider } })
      });
      await fetchMe();
      setMsg("Profile preferences saved.");
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Failed to save profile.");
    }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    setErr("");
    try {
      await apiRequest("/api/settings/password", {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword })
      });
      setCurrentPassword("");
      setNewPassword("");
      setMsg("Password updated.");
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Failed to update password.");
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <Settings className="h-6 w-6 text-violet-400" /> Workspace Settings
        </h1>
        <p className="text-xs text-zinc-400">Manage profile, security credentials, and active sessions.</p>
      </div>

      {msg && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs text-emerald-200">
          {msg}
        </div>
      )}
      {err && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-300">
          {err}
        </div>
      )}

      <Card>
        <h2 className="text-sm font-semibold text-white mb-4">Profile & Defaults</h2>
        <form onSubmit={saveProfile} className="space-y-3">
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label className="text-xs text-zinc-400">Display Name</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-white/10 bg-[#07080d] px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-xs text-zinc-400">Preferred Provider</label>
              <select
                value={defaultProvider}
                onChange={(e) => setDefaultProvider(e.target.value as "gemini" | "openai")}
                className="mt-1 w-full rounded-xl border border-white/10 bg-[#07080d] px-3 py-2 text-sm text-white"
              >
                <option value="gemini">Google Gemini</option>
                <option value="openai">OpenAI</option>
              </select>
            </div>
          </div>
          <Button type="submit" size="sm">
            Save Preferences
          </Button>
        </form>
      </Card>

      <Card>
        <h2 className="text-sm font-semibold text-white mb-4">Security — Change Password</h2>
        <form onSubmit={changePassword} className="grid gap-3 md:grid-cols-3 items-end">
          <div>
            <label className="text-xs text-zinc-400">Current Password</label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="mt-1 w-full rounded-xl border border-white/10 bg-[#07080d] px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="text-xs text-zinc-400">New Password</label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="mt-1 w-full rounded-xl border border-white/10 bg-[#07080d] px-3 py-2 text-sm text-white"
            />
          </div>
          <Button type="submit" size="sm" variant="secondary">
            Update Password
          </Button>
        </form>
      </Card>

      <Card>
        <h2 className="text-sm font-semibold text-white mb-3">Active Sessions</h2>
        <div className="space-y-2 text-xs">
          {sessions.map((s) => (
            <div key={s.id} className="flex items-center justify-between rounded-xl bg-white/5 px-3 py-2">
              <div className="truncate text-zinc-300">{s.userAgent || "Web Session"}</div>
              <Badge tone="cyan">{s.ipAddress || "local"}</Badge>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
