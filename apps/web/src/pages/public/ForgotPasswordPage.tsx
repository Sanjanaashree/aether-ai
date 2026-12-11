import React, { useState } from "react";
import { Link } from "react-router-dom";
import { PublicNav } from "../../components/layout/PublicNav";
import { apiRequest } from "../../lib/api";
import { Button, Card } from "../../components/ui/Primitives";

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState("");
  const [devToken, setDevToken] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    setBusy(true);
    try {
      const res = await apiRequest<{ message: string; devResetToken?: string }>(
        "/api/auth/forgot-password",
        { method: "POST", body: JSON.stringify({ email }) }
      );
      setMsg(res.message);
      if (res.devResetToken) setDevToken(res.devResetToken);
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Request failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#07080d] text-[#f3f4f8]">
      <PublicNav />
      <div className="mx-auto max-w-md px-6 py-20">
        <Card glow>
          <h1 className="text-2xl font-bold text-white">Reset Password</h1>
          <p className="mt-1 text-xs text-zinc-400">
            Enter your account email to generate a secure password reset token.
          </p>

          {msg && (
            <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200 space-y-2">
              <p>{msg}</p>
              {devToken && (
                <div>
                  <div className="font-semibold">Development Reset Token:</div>
                  <code className="block break-all text-cyan-300">{devToken}</code>
                  <Link
                    to={`/reset-password?token=${encodeURIComponent(devToken)}`}
                    className="inline-block mt-1 text-violet-300 underline"
                  >
                    Proceed to Reset Password →
                  </Link>
                </div>
              )}
            </div>
          )}
          {err && (
            <div className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
              {err}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
              className="w-full rounded-xl border border-white/10 bg-[#07080d] px-3.5 py-2.5 text-sm text-white"
            />
            <Button type="submit" disabled={busy} className="w-full">
              {busy ? "Generating..." : "Request Reset Token"}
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
