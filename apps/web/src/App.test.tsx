import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { MemoryRouter } from "react-router-dom";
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
    expect(screen.getByText(/Enterprise/i)).toBeInTheDocument();
  });
});
