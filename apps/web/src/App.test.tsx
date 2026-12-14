import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { MemoryRouter } from "react-router-dom";
import { normalizeApiBase } from "./lib/api";
import { LandingPage } from "./pages/public/LandingPage";
import { PricingPage } from "./pages/public/PricingPage";

describe("AETHER AI Frontend", () => {
  it("renders the landing page with AETHER AI branding and tagline", () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );
    expect(screen.getAllByText(/AETHER AI/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/One Intelligence\./i)).toBeInTheDocument();
    expect(screen.getByText(/Infinite Possibilities\./i)).toBeInTheDocument();
  });

  it("renders the pricing page tiers", () => {
    render(
      <MemoryRouter>
        <PricingPage />
      </MemoryRouter>
    );
    expect(screen.getByText(/Free Workspace/i)).toBeInTheDocument();
    expect(screen.getByText(/Pro Intelligence/i)).toBeInTheDocument();
    expect(screen.getByText(/Enterprise/i, { selector: 'h2' })).toBeInTheDocument();
  });

  it("normalizes VITE_API_URL and rejects accidental Vercel dashboard URLs", () => {
    expect(normalizeApiBase(undefined)).toBe("");
    expect(normalizeApiBase("")).toBe("");
    expect(normalizeApiBase("https://aether-api.onrender.com/")).toBe(
      "https://aether-api.onrender.com"
    );
    expect(() =>
      normalizeApiBase("https://vercel.com/lunarsanjanaashree-8051/aether-ai/settings/environment")
    ).toThrow(/Vercel dashboard URL/i);
  });
});
