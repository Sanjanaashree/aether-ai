import { PrismaClient, AgentType, ProviderStatus, UserRole } from "@prisma/client";
import { randomBytes, scryptSync } from "node:crypto";

const prisma = new PrismaClient();

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

async function main() {
  const defaultAgents = [
    {
      slug: "research-agent",
      name: "Research Agent",
      type: AgentType.RESEARCH,
      description: "Decomposes complex questions, gathers verified sources, and synthesizes cited reports.",
      systemPrompt: "You are AETHER Research Agent. Separate retrieved facts from AI analysis and cite every source.",
      allowedTools: ["web_search", "analyze_document", "save_report"]
    },
    {
      slug: "coding-agent",
      name: "Coding Agent",
      type: AgentType.CODING,
      description: "Architects features, generates multi-file diffs, and validates type safety.",
      systemPrompt: "You are AETHER Coding Agent. Produce clean, modular, secure TypeScript/React/Node code.",
      allowedTools: ["read_project_file", "propose_file_edit", "create_project_file"]
    },
    {
      slug: "debugging-agent",
      name: "Debugging Agent",
      type: AgentType.DEBUGGING,
      description: "Traces stack traces, isolates root causes, and proposes minimal safe fixes.",
      systemPrompt: "You are AETHER Debugging Agent. Identify root causes from logs/code without guessing.",
      allowedTools: ["read_project_file", "analyze_error", "propose_file_edit"]
    },
    {
      slug: "writing-agent",
      name: "Writing Agent",
      type: AgentType.WRITING,
      description: "Drafts technical documentation, articles, product briefs, and executive summaries.",
      systemPrompt: "You are AETHER Writing Agent. Produce clear, structured, publication-grade writing.",
      allowedTools: ["read_project_file", "save_creative_item"]
    },
    {
      slug: "planning-agent",
      name: "Planning Agent",
      type: AgentType.PLANNING,
      description: "Breaks down objectives into actionable milestones, dependencies, and risk checks.",
      systemPrompt: "You are AETHER Planning Agent. Create concrete, phased execution plans with clear acceptance criteria.",
      allowedTools: ["read_project_file", "create_project_plan"]
    },
    {
      slug: "review-agent",
      name: "Review Agent",
      type: AgentType.REVIEW,
      description: "Audits code, architecture, security posture, and edge-case coverage.",
      systemPrompt: "You are AETHER Review Agent. Perform rigorous security, correctness, and maintainability reviews.",
      allowedTools: ["read_project_file", "security_audit"]
    }
  ];

  for (const agent of defaultAgents) {
    await prisma.agent.upsert({
      where: { slug: agent.slug },
      update: {
        name: agent.name,
        description: agent.description,
        systemPrompt: agent.systemPrompt,
        allowedTools: agent.allowedTools
      },
      create: agent
    });
  }

  const providers = [
    {
      slug: "gemini",
      name: "Google Gemini",
      status: process.env.GOOGLE_API_KEY ? ProviderStatus.ACTIVE : ProviderStatus.UNCONFIGURED,
      defaultModel: "gemini-3.5-flash-lite",
      modelsJson: ["gemini-3.5-flash-lite", "gemini-3.5-flash-lite", "gemini-3.5-flash-lite"]
    },
    {
      slug: "openai",
      name: "OpenAI",
      status: process.env.OPENAI_API_KEY ? ProviderStatus.ACTIVE : ProviderStatus.UNCONFIGURED,
      defaultModel: "gpt-4o-mini",
      modelsJson: ["gpt-4o-mini", "gpt-4o", "o3-mini"]
    }
  ];

  for (const p of providers) {
    await prisma.aIProvider.upsert({
      where: { slug: p.slug },
      update: {
        name: p.name,
        status: p.status,
        defaultModel: p.defaultModel,
        modelsJson: p.modelsJson
      },
      create: p
    });
  }

  const adminEmail = process.env.SEED_ADMIN_EMAIL || "admin@aether.ai";
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || "AetherAdmin!2026";
  const existingAdmin = await prisma.user.findUnique({ where: { email: adminEmail } });
  if (!existingAdmin) {
    await prisma.user.create({
      data: {
        email: adminEmail,
        name: "Aether Administrator",
        passwordHash: hashPassword(adminPassword),
        role: UserRole.ADMIN,
        subscription: {
          create: {
            tier: "ENTERPRISE",
            monthlyTokenLimit: 10000000
          }
        }
      }
    });
  }

  console.log("Seed completed: agents, providers, and initial admin verified.");
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
