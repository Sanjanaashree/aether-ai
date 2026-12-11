import React, { useState } from "react";
import { PublicNav } from "../../components/layout/PublicNav";
import { Badge, Button, Card } from "../../components/ui/Primitives";

export function ContactPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitted(true);
  }

  return (
    <div className="min-h-screen bg-[#07080d] text-[#f3f4f8]">
      <PublicNav />
      <div className="mx-auto max-w-2xl px-6 py-16">
        <Badge tone="cyan">Contact</Badge>
        <h1 className="mt-4 text-3xl font-bold text-white">Connect with AETHER AI</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Questions on enterprise deployment, isolated execution workers, or custom provider integrations?
        </p>

        <Card glow className="mt-8">
          {submitted ? (
            <div className="py-6 text-center space-y-2">
              <div className="text-base font-semibold text-emerald-300">Inquiry Logged</div>
              <p className="text-xs text-zinc-400">
                Thank you, {name}. Note: Live email forwarding requires SMTP configuration on your server.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className="w-full rounded-xl border border-white/10 bg-[#07080d] px-3.5 py-2.5 text-sm text-white"
              />
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="w-full rounded-xl border border-white/10 bg-[#07080d] px-3.5 py-2.5 text-sm text-white"
              />
              <textarea
                required
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="How can we help?"
                className="w-full rounded-xl border border-white/10 bg-[#07080d] p-3.5 text-sm text-white"
              />
              <Button type="submit" className="w-full">Send Message</Button>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}
