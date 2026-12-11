import React from "react";
import { PublicNav } from "../../components/layout/PublicNav";
import { Badge, Card } from "../../components/ui/Primitives";

export function TermsPage() {
  return (
    <div className="min-h-screen bg-[#07080d] text-[#f3f4f8]">
      <PublicNav />
      <div className="mx-auto max-w-4xl px-6 py-16 space-y-6">
        <Badge tone="neutral">Legal</Badge>
        <h1 className="text-3xl font-bold text-white">Terms of Service</h1>
        <Card className="space-y-3 text-sm text-zinc-300">
          <p>
            AETHER AI provides unified conversational, research, creative, coding, and agentic tools
            subject to responsible usage and provider API policies.
          </p>
          <p>
            Users retain ownership of their projects, uploaded files, and generated outputs. Automated
            code execution is isolated and requires explicit sandbox worker configuration.
          </p>
        </Card>
      </div>
    </div>
  );
}

export function PrivacyPage() {
  return (
    <div className="min-h-screen bg-[#07080d] text-[#f3f4f8]">
      <PublicNav />
      <div className="mx-auto max-w-4xl px-6 py-16 space-y-6">
        <Badge tone="neutral">Privacy</Badge>
        <h1 className="text-3xl font-bold text-white">Privacy Policy</h1>
        <Card className="space-y-3 text-sm text-zinc-300">
          <p>
            Passwords are stored using salted scrypt hashes. Sessions use signed HTTP-only cookies.
            Per-user AI provider keys are encrypted with AES-256-GCM and never returned in plaintext.
          </p>
          <p>
            You may export all workspace data or permanently delete your account from Workspace Settings.
          </p>
        </Card>
      </div>
    </div>
  );
}
