import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { PublicNav } from "../../components/layout/PublicNav";
import { Button, Card } from "../../components/ui/Primitives";
import { useAuthStore } from "../../store/useAuthStore";

export function LoginPage() {
  const navigate = useNavigate();
  const login = useAuthStore((s) => s.login);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await login(email, password);
      navigate("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#07080d] text-[#f3f4f8]">
      <PublicNav />
      <div className="mx-auto flex max-w-md flex-col justify-center px-6 py-20">
        <Card glow>
          <h1 className="text-2xl font-bold text-white">Sign in to AETHER AI</h1>
          <p className="mt-1 text-sm text-zinc-400">Access your unified AI workspace.</p>

          {error && (
            <div className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-medium text-zinc-300">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="mt-1.5 w-full rounded-xl border border-white/10 bg-[#07080d] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-violet-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1.5 w-full rounded-xl border border-white/10 bg-[#07080d] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-violet-500 focus:outline-none"
              />
            </div>

            <Button type="submit" disabled={submitting} className="w-full">
              {submitting ? "Signing in..." : "Sign in"}
            </Button>
          </form>

          <div className="mt-5 flex items-center justify-between text-xs text-zinc-400">
            <Link to="/forgot-password" className="text-cyan-400 hover:underline">
              Forgot password?
            </Link>
            <span>
              New?{" "}
              <Link to="/register" className="text-violet-400 hover:underline">
                Create account
              </Link>
            </span>
          </div>
        </Card>
      </div>
    </div>
  );
}
