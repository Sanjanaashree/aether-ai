import React from "react";

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
}) {
  const variants = {
    primary:
      "bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white shadow-[0_0_20px_rgba(124,58,237,0.35)] border border-violet-400/20",
    secondary:
      "bg-[#151824] hover:bg-[#1c2030] text-zinc-100 border border-white/10 hover:border-violet-400/40",
    ghost:
      "bg-transparent hover:bg-white/5 text-zinc-300 hover:text-white border border-transparent",
    danger:
      "bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30"
  };

  const sizes = {
    sm: "px-3 py-1.5 text-xs rounded-lg",
    md: "px-4 py-2 text-sm rounded-xl",
    lg: "px-5 py-2.5 text-sm rounded-xl"
  };

  return (
    <button
      className={`inline-flex items-center justify-center gap-2 font-medium transition-all duration-150 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function Card({
  className = "",
  glow = false,
  children
}: {
  className?: string;
  glow?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`rounded-2xl p-5 ${
        glow ? "aether-card aether-glow-border" : "aether-card"
      } ${className}`}
    >
      {children}
    </div>
  );
}

export function Badge({
  tone = "neutral",
  children
}: {
  tone?: "violet" | "cyan" | "emerald" | "amber" | "rose" | "neutral";
  children: React.ReactNode;
}) {
  const map = {
    violet: "bg-violet-500/15 text-violet-300 border-violet-500/30",
    cyan: "bg-cyan-500/15 text-cyan-300 border-cyan-500/30",
    emerald: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    amber: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    rose: "bg-rose-500/15 text-rose-300 border-rose-500/30",
    neutral: "bg-white/5 text-zinc-300 border-white/10"
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${map[tone]}`}
    >
      {children}
    </span>
  );
}

export function ConfigBanner({
  title,
  message
}: {
  title: string;
  message: string;
}) {
  return (
    <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
      <div className="font-semibold text-amber-100">{title}</div>
      <div className="mt-0.5 text-amber-200/85">{message}</div>
    </div>
  );
}
