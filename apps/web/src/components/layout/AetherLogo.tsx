import React from "react";

export function AetherLogo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div className="relative flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 via-indigo-600 to-cyan-500 shadow-[0_0_20px_rgba(139,92,246,0.45)]">
        <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 text-white" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M12 3L4 19h4l1.6-3.5h4.8L16 19h4L12 3z" strokeLinejoin="round" />
          <circle cx="12" cy="11" r="1.4" fill="currentColor" stroke="none" />
        </svg>
      </div>
      {!compact && (
        <div className="flex flex-col leading-none">
          <span className="text-sm font-bold tracking-wider text-white">AETHER AI</span>
          <span className="text-[10px] font-medium tracking-widest text-cyan-400/80 uppercase">
            Intelligence OS
          </span>
        </div>
      )}
    </div>
  );
}
