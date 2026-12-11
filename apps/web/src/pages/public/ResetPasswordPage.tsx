import React, { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { PublicNav } from "../../components/layout/PublicNav";
import { apiRequest } from "../../lib/api";
import { Button, Card } from "../../components/ui/Primitives";

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [token, setToken] = useState(params.get("token") || "");
  const [newPassword, setNewPassword] = useState("");
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      await apiRequest("/api/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ token, newPassword })
      });
      setDone(true);
      setTimeout(() => navigate("/login"), 1200);
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Password reset failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#07080d] text-[#f3f4f8]">
      <PublicNav />
      <div className="mx-auto max-w-md px-6 py-20">
        <Card glow>
          <h1 className="text-2xl font-bold text-white">Choose New Password</h1>
          {done && (
            <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
              Password updated! Redirecting to login...
            </div>
          )}
          {err && (
            <div className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
              {err}
            </div>
          )}
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <input
              required
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Reset token"
              className="w-full rounded-xl border border-white/10 bg-[#07080d] px-3.5 py-2.5 text-sm text-white"
            />
            <input
              required
              minLength={8}
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password (min 8 chars)"
              className="w-full rounded-xl border border-white/10 bg-[#07080d] px-3.5 py-2.5 text-sm text-white"
            />
            <Button type="submit" disabled={busy} className="w-full">
              {busy ? "Resetting..." : "Update Password"}
            </Button>
          </form>
          <p className="mt-4 text-center text-xs text-zinc-400">
            <Link to="/login" className="text-violet-400 hover:underline">
              Back to Sign in
            </Link>
          </p>
        </Card>
      </div>
    </div>
  );
}
