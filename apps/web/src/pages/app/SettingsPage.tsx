import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Download, KeyRound, Settings, ShieldAlert, Trash2 } from "lucide-react";
import { apiRequest } from "../../lib/api";
import { useAuthStore } from "../../store/useAuthStore";
import { Badge, Button, Card } from "../../components/ui/Primitives";

interface ProviderCfg {
  id: string;
  provider: "gemini" | "openai";
  maskedKey: string;
  defaultModel?: string | null;
  isEnabled: boolean;
  lastTestStatus?: string | null;
}

export function SettingsPage() {
  const navigate = useNavigate();
  const { user, fetchMe, logout } = useAuthStore();
  const [name, setName] = useState(user?.name || "");
  const [defaultProvider, setDefaultProvider] = useState<"gemini" | "openai">(
    user?.preferences?.defaultProvider || "gemini"
  );
  const [theme, setTheme] = useState<"obsidian-violet" | "midnight-cyan" | "carbon-minimal">("obsidian-violet");
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [agentNotifications, setAgentNotifications] = useState(true);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [deletePassword, setDeletePassword] = useState("");

  const [providerConfigs, setProviderConfigs] = useState<ProviderCfg[]>([]);
  const [geminiKey, setGeminiKey] = useState("");
  const [openaiKey, setOpenaiKey] = useState("");

  const [sessions, setSessions] = useState<
    Array<{ id: string; userAgent?: string; ipAddress?: string; createdAt: string }>
  >([]);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  async function loadAll() {
    const [sessRes, setRes] = await Promise.all([
      apiRequest<{ sessions: typeof sessions }>("/api/settings/sessions"),
      apiRequest<{
        settings: {
          theme?: typeof theme;
          emailNotifications?: boolean;
          agentNotifications?: boolean;
          defaultProvider?: "gemini" | "openai";
        } | null;
        providerConfigs: ProviderCfg[];
      }>("/api/settings")
    ]);
    setSessions(sessRes.sessions);
    setProviderConfigs(setRes.providerConfigs || []);
    if (setRes.settings) {
      if (setRes.settings.theme) setTheme(setRes.settings.theme);
      if (typeof setRes.settings.emailNotifications === "boolean") {
        setEmailNotifications(setRes.settings.emailNotifications);
      }
      if (typeof setRes.settings.agentNotifications === "boolean") {
        setAgentNotifications(setRes.settings.agentNotifications);
      }
      if (setRes.settings.defaultProvider) setDefaultProvider(setRes.settings.defaultProvider);
    }
  }

  useEffect(() => {
    if (user) {
      setName(user.name || "");
      if (user.preferences?.defaultProvider) {
        setDefaultProvider(user.preferences.defaultProvider);
      }
    }
  }, [user]);

  useEffect(() => {
    loadAll().catch(() => null);
  }, []);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    setErr("");
    try {
      await apiRequest("/api/settings/profile", {
        method: "PATCH",
        body: JSON.stringify({
          name,
          preferences: { defaultProvider },
          settings: { theme, emailNotifications, agentNotifications, defaultProvider }
        })
      });
      await fetchMe();
      setMsg("Profile, theme, and notification preferences saved.");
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

  async function saveProviderKey(provider: "gemini" | "openai", apiKey: string) {
    setMsg("");
    setErr("");
    try {
      await apiRequest("/api/settings/providers", {
        method: "PUT",
        body: JSON.stringify({ provider, apiKey })
      });
      if (provider === "gemini") setGeminiKey("");
      if (provider === "openai") setOpenaiKey("");
      await loadAll();
      setMsg(`${provider.toUpperCase()} API key encrypted and stored server-side.`);
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Failed to save provider key.");
    }
  }

  async function testProvider(provider: "gemini" | "openai") {
    setMsg("");
    setErr("");
    try {
      const res = await apiRequest<{ ok: boolean; message: string }>(
        `/api/settings/providers/${provider}/test`,
        { method: "POST" }
      );
      await loadAll();
      if (res.ok) setMsg(res.message);
      else setErr(res.message);
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Provider test failed.");
    }
  }

  async function removeProvider(provider: "gemini" | "openai") {
    await apiRequest(`/api/settings/providers/${provider}`, { method: "DELETE" });
    await loadAll();
    setMsg(`Removed stored ${provider} credential.`);
  }

  async function exportAllData() {
    const data = await apiRequest("/api/users/export");
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "aether-ai-workspace-export.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleDeleteAccount(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    try {
      await apiRequest("/api/users/me", {
        method: "DELETE",
        body: JSON.stringify({ password: deletePassword })
      });
      await logout();
      navigate("/");
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Account deletion failed.");
    }
  }

  const geminiCfg = providerConfigs.find((c) => c.provider === "gemini");
  const openaiCfg = providerConfigs.find((c) => c.provider === "openai");

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <Settings className="h-6 w-6 text-violet-400" /> Workspace Settings
        </h1>
        <p className="text-xs text-zinc-400">
          Profile, AI provider keys (AES-256-GCM encrypted server-side), theme, security, and data controls.
        </p>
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

      {/* Profile, Theme & Notifications */}
      <Card>
        <h2 className="text-sm font-semibold text-white mb-4">Profile, Theme & Preferences</h2>
        <form onSubmit={saveProfile} className="space-y-4">
          <div className="grid gap-3 md:grid-cols-3">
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
            <div>
              <label className="text-xs text-zinc-400">Theme Preset</label>
              <select
                value={theme}
                onChange={(e) => setTheme(e.target.value as typeof theme)}
                className="mt-1 w-full rounded-xl border border-white/10 bg-[#07080d] px-3 py-2 text-sm text-white"
              >
                <option value="obsidian-violet">Obsidian Violet</option>
                <option value="midnight-cyan">Midnight Cyan</option>
                <option value="carbon-minimal">Carbon Minimal</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-5 text-xs text-zinc-300">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={agentNotifications}
                onChange={(e) => setAgentNotifications(e.target.checked)}
                className="accent-violet-500"
              />
              In-app agent execution notifications
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={emailNotifications}
                onChange={(e) => setEmailNotifications(e.target.checked)}
                className="accent-violet-500"
              />
              Email alert preferences
            </label>
          </div>

          <Button type="submit" size="sm">
            Save Preferences
          </Button>
        </form>
      </Card>

      {/* AI Provider Credentials */}
      <Card glow>
        <h2 className="text-sm font-semibold text-white mb-1 flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-cyan-400" /> AI Provider Credentials
        </h2>
        <p className="text-xs text-zinc-400 mb-4">
          Server environment keys are used by default. Optional personal keys stored here are encrypted server-side and masked.
        </p>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-white/10 bg-[#07080d] p-3.5 space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-white">Google Gemini</span>
              <Badge tone={geminiCfg ? "emerald" : "neutral"}>
                {geminiCfg ? geminiCfg.maskedKey : "Using Server Env"}
              </Badge>
            </div>
            {geminiCfg?.lastTestStatus && (
              <div className="text-[11px] text-zinc-400">Last test: {geminiCfg.lastTestStatus}</div>
            )}
            <input
              type="password"
              value={geminiKey}
              onChange={(e) => setGeminiKey(e.target.value)}
              placeholder="Paste GEMINI_API_KEY..."
              className="w-full rounded-lg border border-white/10 bg-[#0e1018] px-2.5 py-1.5 text-xs text-white"
            />
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                disabled={geminiKey.trim().length < 10}
                onClick={() => saveProviderKey("gemini", geminiKey)}
              >
                Save Key
              </Button>
              <Button size="sm" variant="secondary" onClick={() => testProvider("gemini")}>
                Test Connection
              </Button>
              {geminiCfg && (
                <Button size="sm" variant="danger" onClick={() => removeProvider("gemini")}>
                  Remove
                </Button>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#07080d] p-3.5 space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-white">OpenAI</span>
              <Badge tone={openaiCfg ? "emerald" : "neutral"}>
                {openaiCfg ? openaiCfg.maskedKey : "Using Server Env"}
              </Badge>
            </div>
            {openaiCfg?.lastTestStatus && (
              <div className="text-[11px] text-zinc-400">Last test: {openaiCfg.lastTestStatus}</div>
            )}
            <input
              type="password"
              value={openaiKey}
              onChange={(e) => setOpenaiKey(e.target.value)}
              placeholder="Paste OPENAI_API_KEY..."
              className="w-full rounded-lg border border-white/10 bg-[#0e1018] px-2.5 py-1.5 text-xs text-white"
            />
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                disabled={openaiKey.trim().length < 10}
                onClick={() => saveProviderKey("openai", openaiKey)}
              >
                Save Key
              </Button>
              <Button size="sm" variant="secondary" onClick={() => testProvider("openai")}>
                Test Connection
              </Button>
              {openaiCfg && (
                <Button size="sm" variant="danger" onClick={() => removeProvider("openai")}>
                  Remove
                </Button>
              )}
            </div>
          </div>
        </div>
      </Card>

      {/* Password & Sessions */}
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

      {/* Data Export & Account Deletion */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-white">Data Export</h2>
            <p className="text-xs text-zinc-400">Download all projects, chats, creative outputs, and workflows as JSON.</p>
          </div>
          <Button variant="secondary" size="sm" onClick={exportAllData}>
            <Download className="h-3.5 w-3.5" /> Export Workspace Data
          </Button>
        </div>

        <form onSubmit={handleDeleteAccount} className="border-t border-white/8 pt-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-rose-300">
            <ShieldAlert className="h-4 w-4" /> Danger Zone — Delete Account
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              type="password"
              required
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
              placeholder="Confirm password to permanently delete account"
              className="flex-1 min-w-[240px] rounded-xl border border-rose-500/30 bg-[#07080d] px-3 py-2 text-xs text-white"
            />
            <Button type="submit" variant="danger" size="sm">
              <Trash2 className="h-3.5 w-3.5" /> Delete Account
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
