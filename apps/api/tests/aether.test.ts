import { beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import type { PrismaClient } from "@prisma/client";
import { createApp } from "../src/app.js";
import { gateway } from "../src/gateway/gateway.js";
import { setPrismaClient } from "../src/lib/prisma.js";

function createInMemoryPrisma() {
  let seq = 1;
  const nextId = (prefix: string) => `${prefix}_${seq++}`;

  const db = {
    users: [] as any[],
    sessions: [] as any[],
    projects: [] as any[],
    projectFiles: [] as any[],
    conversations: [] as any[],
    messages: [] as any[],
    attachments: [] as any[],
    modelUsages: [] as any[],
    agents: [
      {
        id: "agent_1",
        userId: null,
        slug: "coding-agent",
        name: "Coding Agent",
        type: "CODING",
        description: "Coding specialist",
        systemPrompt: "You are a coding agent.",
        allowedTools: ["read_project_file", "propose_file_edit"],
        isActive: true
      }
    ] as any[],
    agentTasks: [] as any[],
    toolRuns: [] as any[],
    workflows: [] as any[],
    notifications: [] as any[],
    userSettings: [] as any[],
    providerConfigs: [] as any[],
    generatedFiles: [] as any[],
    verificationTokens: [] as any[],
    auditLogs: [] as any[],
    subscriptions: [] as any[],
    researchReports: [] as any[],
    creativeItems: [] as any[]
  };

  const matchWhere = (row: any, where: any): boolean => {
    if (!where) return true;
    for (const [k, v] of Object.entries(where)) {
      if (k === "OR" && Array.isArray(v)) {
        if (!v.some((sub) => matchWhere(row, sub))) return false;
        continue;
      }
      if (k === "project" && v && typeof v === "object") {
        const proj = db.projects.find((p) => p.id === row.projectId);
        if (!proj || !matchWhere(proj, v)) return false;
        continue;
      }
      if (k === "messages" && v && typeof v === "object" && "some" in (v as any)) {
        const msgs = db.messages.filter((m) => m.conversationId === row.id);
        if (!msgs.some((m) => matchWhere(m, (v as any).some))) return false;
        continue;
      }
      if (v && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date)) {
        const cond = v as Record<string, any>;
        if ("in" in cond && !cond.in.includes(row[k])) return false;
        if ("gte" in cond && !(new Date(row[k]) >= new Date(cond.gte))) return false;
        if (
          "contains" in cond &&
          !String(row[k] || "")
            .toLowerCase()
            .includes(String(cond.contains).toLowerCase())
        ) {
          return false;
        }
        continue;
      }
      if (row[k] !== v) return false;
    }
    return true;
  };

  const applyData = (existing: any, data: any) => {
    const copy = { ...existing };
    for (const [k, v] of Object.entries(data)) {
      if (v && typeof v === "object" && "increment" in (v as any)) {
        copy[k] = (copy[k] || 0) + (v as any).increment;
      } else {
        copy[k] = v;
      }
    }
    copy.updatedAt = new Date();
    return copy;
  };

  const mock = {
    $queryRaw: async () => [{ "?column?": 1 }],
    user: {
      findUnique: async ({ where, select }: any) => {
        const u = db.users.find((x) => matchWhere(x, where)) || null;
        if (!u) return null;
        if (select?.subscription) {
          return { ...u, subscription: db.subscriptions.find((s) => s.userId === u.id) || null };
        }
        return u;
      },
      findMany: async () =>
        db.users.map((u) => ({
          ...u,
          subscription: db.subscriptions.find((s) => s.userId === u.id) || null,
          _count: {
            conversations: db.conversations.filter((c) => c.userId === u.id).length,
            projects: db.projects.filter((p) => p.userId === u.id).length,
            modelUsages: db.modelUsages.filter((m) => m.userId === u.id).length
          }
        })),
      count: async ({ where }: any = {}) => db.users.filter((u) => matchWhere(u, where)).length,
      create: async ({ data }: any) => {
        const { subscription, ...rest } = data;
        const user = {
          id: nextId("usr"),
          role: "USER",
          status: "ACTIVE",
          createdAt: new Date(),
          updatedAt: new Date(),
          ...rest
        };
        db.users.push(user);
        if (subscription?.create) {
          db.subscriptions.push({
            id: nextId("sub"),
            userId: user.id,
            status: "active",
            ...subscription.create
          });
        }
        return user;
      },
      update: async ({ where, data }: any) => {
        const idx = db.users.findIndex((u) => matchWhere(u, where));
        if (idx < 0) throw new Error("User not found");
        db.users[idx] = applyData(db.users[idx], data);
        return db.users[idx];
      }
    },
    session: {
      create: async ({ data }: any) => {
        const s = { id: nextId("sess"), createdAt: new Date(), ...data };
        db.sessions.push(s);
        return s;
      },
      findUnique: async ({ where, include }: any) => {
        const s = db.sessions.find((x) => matchWhere(x, where)) || null;
        if (!s) return null;
        if (include?.user) {
          return { ...s, user: db.users.find((u) => u.id === s.userId) };
        }
        return s;
      },
      findMany: async ({ where }: any) => db.sessions.filter((s) => matchWhere(s, where)),
      deleteMany: async ({ where }: any) => {
        db.sessions = db.sessions.filter((s) => !matchWhere(s, where));
        return { count: 1 };
      }
    },
    subscription: {
      findUnique: async ({ where }: any) =>
        db.subscriptions.find((s) => matchWhere(s, where)) || null
    },
    conversation: {
      findMany: async ({ where }: any) =>
        db.conversations.filter((c) => matchWhere(c, where)),
      findFirst: async ({ where, include }: any) => {
        const c = db.conversations.find((x) => matchWhere(x, where)) || null;
        if (!c) return null;
        if (include?.messages) {
          const msgs = db.messages
            .filter((m) => m.conversationId === c.id)
            .map((m) => ({
              ...m,
              attachments: db.attachments.filter((a) => a.messageId === m.id)
            }));
          return { ...c, messages: msgs };
        }
        return c;
      },
      create: async ({ data }: any) => {
        const c = {
          id: nextId("conv"),
          isSaved: false,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data
        };
        db.conversations.push(c);
        return c;
      },
      update: async ({ where, data }: any) => {
        const idx = db.conversations.findIndex((c) => matchWhere(c, where));
        db.conversations[idx] = applyData(db.conversations[idx], data);
        return db.conversations[idx];
      },
      delete: async ({ where }: any) => {
        db.conversations = db.conversations.filter((c) => !matchWhere(c, where));
        return {};
      }
    },
    message: {
      findMany: async ({ where }: any) => db.messages.filter((m) => matchWhere(m, where)),
      create: async ({ data }: any) => {
        const m = {
          id: nextId("msg"),
          inputTokens: 0,
          outputTokens: 0,
          estimatedCost: 0,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data
        };
        db.messages.push(m);
        return m;
      },
      delete: async ({ where }: any) => {
        db.messages = db.messages.filter((m) => !matchWhere(m, where));
        return {};
      },
      deleteMany: async ({ where }: any) => {
        db.messages = db.messages.filter((m) => !matchWhere(m, where));
        return { count: 1 };
      }
    },
    attachment: {
      findMany: async ({ where }: any) => db.attachments.filter((a) => matchWhere(a, where)),
      findFirst: async ({ where }: any) =>
        db.attachments.find((a) => matchWhere(a, where)) || null,
      create: async ({ data }: any) => {
        const a = { id: nextId("att"), createdAt: new Date(), ...data };
        db.attachments.push(a);
        return a;
      },
      updateMany: async ({ where, data }: any) => {
        db.attachments = db.attachments.map((a) =>
          matchWhere(a, where) ? applyData(a, data) : a
        );
        return { count: 1 };
      },
      delete: async ({ where }: any) => {
        db.attachments = db.attachments.filter((a) => !matchWhere(a, where));
        return {};
      }
    },
    project: {
      findMany: async ({ where }: any) =>
        db.projects
          .filter((p) => matchWhere(p, where))
          .map((p) => ({
            ...p,
            _count: {
              files: db.projectFiles.filter((f) => f.projectId === p.id).length,
              conversations: db.conversations.filter((c) => c.projectId === p.id).length,
              agentTasks: db.agentTasks.filter((t) => t.projectId === p.id).length
            }
          })),
      findFirst: async ({ where, include }: any) => {
        const p = db.projects.find((x) => matchWhere(x, where)) || null;
        if (!p) return null;
        return {
          ...p,
          ...(include?.files
            ? { files: db.projectFiles.filter((f) => f.projectId === p.id) }
            : {}),
          ...(include?.conversations
            ? { conversations: db.conversations.filter((c) => c.projectId === p.id) }
            : {}),
          ...(include?.agentTasks
            ? { agentTasks: db.agentTasks.filter((t) => t.projectId === p.id) }
            : {})
        };
      },
      create: async ({ data }: any) => {
        const { files, ...rest } = data;
        const p = {
          id: nextId("proj"),
          version: 1,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...rest
        };
        db.projects.push(p);
        const createdFiles: any[] = [];
        for (const f of files?.create || []) {
          const pf = {
            id: nextId("pf"),
            projectId: p.id,
            version: 1,
            createdAt: new Date(),
            updatedAt: new Date(),
            ...f
          };
          db.projectFiles.push(pf);
          createdFiles.push(pf);
        }
        return { ...p, files: createdFiles };
      },
      update: async ({ where, data }: any) => {
        const idx = db.projects.findIndex((p) => matchWhere(p, where));
        db.projects[idx] = applyData(db.projects[idx], data);
        return db.projects[idx];
      },
      delete: async ({ where }: any) => {
        db.projects = db.projects.filter((p) => !matchWhere(p, where));
        return {};
      }
    },
    projectFile: {
      findMany: async ({ where }: any) => db.projectFiles.filter((f) => matchWhere(f, where)),
      findFirst: async ({ where }: any) =>
        db.projectFiles.find((f) => matchWhere(f, where)) || null,
      upsert: async ({ where, update, create }: any) => {
        const key = where.projectId_path;
        const idx = db.projectFiles.findIndex(
          (f) => f.projectId === key.projectId && f.path === key.path
        );
        if (idx >= 0) {
          db.projectFiles[idx] = applyData(db.projectFiles[idx], update);
          return db.projectFiles[idx];
        }
        const pf = { id: nextId("pf"), version: 1, createdAt: new Date(), updatedAt: new Date(), ...create };
        db.projectFiles.push(pf);
        return pf;
      },
      delete: async ({ where }: any) => {
        db.projectFiles = db.projectFiles.filter((f) => !matchWhere(f, where));
        return {};
      }
    },
    modelUsage: {
      create: async ({ data }: any) => {
        const mu = { id: nextId("mu"), createdAt: new Date(), ...data };
        db.modelUsages.push(mu);
        return mu;
      },
      aggregate: async ({ where }: any = {}) => {
        const rows = db.modelUsages.filter((m) => matchWhere(m, where));
        return {
          _count: { id: rows.length },
          _sum: {
            totalTokens: rows.reduce((a, b) => a + (b.totalTokens || 0), 0),
            estimatedCost: rows.reduce((a, b) => a + (b.estimatedCost || 0), 0)
          }
        };
      },
      count: async ({ where }: any = {}) =>
        db.modelUsages.filter((m) => matchWhere(m, where)).length,
      findMany: async ({ where }: any = {}) =>
        db.modelUsages.filter((m) => matchWhere(m, where)),
      groupBy: async () => []
    },
    agent: {
      findMany: async ({ where }: any = {}) =>
        db.agents.filter((a) => matchWhere(a, where)),
      findUnique: async ({ where }: any) =>
        db.agents.find((a) => matchWhere(a, where)) || null,
      findFirst: async ({ where }: any) =>
        db.agents.find((a) => matchWhere(a, where)) || null,
      create: async ({ data }: any) => {
        const a = { id: nextId("ag"), isActive: true, createdAt: new Date(), updatedAt: new Date(), ...data };
        db.agents.push(a);
        return a;
      },
      update: async ({ where, data }: any) => {
        const idx = db.agents.findIndex((a) => matchWhere(a, where));
        db.agents[idx] = applyData(db.agents[idx], data);
        return db.agents[idx];
      },
      delete: async ({ where }: any) => {
        db.agents = db.agents.filter((a) => !matchWhere(a, where));
        return {};
      }
    },
    agentTask: {
      findMany: async ({ where }: any) =>
        db.agentTasks
          .filter((t) => matchWhere(t, where))
          .map((t) => ({
            ...t,
            agent: db.agents.find((a) => a.id === t.agentId),
            toolRuns: db.toolRuns.filter((tr) => tr.taskId === t.id)
          })),
      findFirst: async ({ where, include }: any) => {
        const t = db.agentTasks.find((x) => matchWhere(x, where)) || null;
        if (!t) return null;
        return {
          ...t,
          agent: db.agents.find((a) => a.id === t.agentId),
          toolRuns: db.toolRuns.filter((tr) => tr.taskId === t.id),
          ...(include?.project
            ? {
                project: t.projectId
                  ? {
                      ...db.projects.find((p) => p.id === t.projectId),
                      files: db.projectFiles.filter((f) => f.projectId === t.projectId)
                    }
                  : null
              }
            : {})
        };
      },
      create: async ({ data }: any) => {
        const t = {
          id: nextId("task"),
          currentStep: 0,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data
        };
        db.agentTasks.push(t);
        return {
          ...t,
          agent: db.agents.find((a) => a.id === t.agentId),
          toolRuns: []
        };
      },
      update: async ({ where, data }: any) => {
        const idx = db.agentTasks.findIndex((t) => matchWhere(t, where));
        db.agentTasks[idx] = applyData(db.agentTasks[idx], data);
        const t = db.agentTasks[idx];
        return {
          ...t,
          agent: db.agents.find((a) => a.id === t.agentId),
          toolRuns: db.toolRuns.filter((tr) => tr.taskId === t.id)
        };
      },
      groupBy: async () => []
    },
    toolRun: {
      create: async ({ data }: any) => {
        const tr = { id: nextId("tr"), createdAt: new Date(), ...data };
        db.toolRuns.push(tr);
        return tr;
      },
      findFirst: async ({ where }: any) =>
        db.toolRuns.find((tr) => matchWhere(tr, where)) || null,
      update: async ({ where, data }: any) => {
        const idx = db.toolRuns.findIndex((tr) => matchWhere(tr, where));
        db.toolRuns[idx] = applyData(db.toolRuns[idx], data);
        return db.toolRuns[idx];
      }
    },
    auditLog: {
      create: async ({ data }: any) => {
        const log = { id: nextId("log"), createdAt: new Date(), ...data };
        db.auditLogs.push(log);
        return log;
      },
      findMany: async () => db.auditLogs
    },
    researchReport: {
      findMany: async ({ where }: any) =>
        db.researchReports.filter((r) => matchWhere(r, where)),
      findFirst: async ({ where }: any) =>
        db.researchReports.find((r) => matchWhere(r, where)) || null,
      create: async ({ data }: any) => {
        const r = { id: nextId("rep"), createdAt: new Date(), updatedAt: new Date(), ...data };
        db.researchReports.push(r);
        return r;
      },
      delete: async ({ where }: any) => {
        db.researchReports = db.researchReports.filter((r) => !matchWhere(r, where));
        return {};
      }
    },
    creativeItem: {
      findMany: async ({ where }: any) => db.creativeItems.filter((c) => matchWhere(c, where)),
      findFirst: async ({ where }: any) =>
        db.creativeItems.find((c) => matchWhere(c, where)) || null,
      create: async ({ data }: any) => {
        const c = { id: nextId("cre"), createdAt: new Date(), ...data };
        db.creativeItems.push(c);
        return c;
      },
      delete: async ({ where }: any) => {
        db.creativeItems = db.creativeItems.filter((c) => !matchWhere(c, where));
        return {};
      }
    },
    notification: {
      findMany: async ({ where }: any) => db.notifications.filter((n) => matchWhere(n, where)),
      create: async ({ data }: any) => {
        const n = { id: nextId("notif"), read: false, createdAt: new Date(), ...data };
        db.notifications.push(n);
        return n;
      },
      updateMany: async ({ where, data }: any) => {
        db.notifications = db.notifications.map((n) => (matchWhere(n, where) ? applyData(n, data) : n));
        return { count: 1 };
      },
      deleteMany: async ({ where }: any) => {
        db.notifications = db.notifications.filter((n) => !matchWhere(n, where));
        return { count: 1 };
      }
    },
    workflow: {
      findMany: async ({ where }: any) => db.workflows.filter((w) => matchWhere(w, where)),
      findFirst: async ({ where }: any) => db.workflows.find((w) => matchWhere(w, where)) || null,
      create: async ({ data }: any) => {
        const w = { id: nextId("wf"), createdAt: new Date(), updatedAt: new Date(), ...data };
        db.workflows.push(w);
        return w;
      },
      update: async ({ where, data }: any) => {
        const idx = db.workflows.findIndex((w) => matchWhere(w, where));
        db.workflows[idx] = applyData(db.workflows[idx], data);
        return db.workflows[idx];
      },
      delete: async ({ where }: any) => {
        db.workflows = db.workflows.filter((w) => !matchWhere(w, where));
        return {};
      }
    },
    userSettings: {
      findUnique: async ({ where }: any) => db.userSettings.find((s) => matchWhere(s, where)) || null,
      upsert: async ({ where, update, create }: any) => {
        const idx = db.userSettings.findIndex((s) => matchWhere(s, where));
        if (idx >= 0) {
          db.userSettings[idx] = applyData(db.userSettings[idx], update);
          return db.userSettings[idx];
        }
        const s = { id: nextId("us"), updatedAt: new Date(), ...create };
        db.userSettings.push(s);
        return s;
      }
    },
    aIProviderConfiguration: {
      findMany: async ({ where }: any) => db.providerConfigs.filter((c) => matchWhere(c, where)),
      findUnique: async ({ where }: any) => {
        const key = where.userId_provider;
        if (key) {
          return db.providerConfigs.find((c) => c.userId === key.userId && c.provider === key.provider) || null;
        }
        return db.providerConfigs.find((c) => matchWhere(c, where)) || null;
      },
      upsert: async ({ where, update, create }: any) => {
        const key = where.userId_provider;
        const idx = db.providerConfigs.findIndex(
          (c) => c.userId === key.userId && c.provider === key.provider
        );
        if (idx >= 0) {
          db.providerConfigs[idx] = applyData(db.providerConfigs[idx], update);
          return db.providerConfigs[idx];
        }
        const c = { id: nextId("pc"), createdAt: new Date(), updatedAt: new Date(), ...create };
        db.providerConfigs.push(c);
        return c;
      },
      update: async ({ where, data }: any) => {
        const idx = db.providerConfigs.findIndex((c) => matchWhere(c, where));
        db.providerConfigs[idx] = applyData(db.providerConfigs[idx], data);
        return db.providerConfigs[idx];
      },
      deleteMany: async ({ where }: any) => {
        db.providerConfigs = db.providerConfigs.filter((c) => !matchWhere(c, where));
        return { count: 1 };
      }
    },
    generatedFile: {
      findMany: async ({ where }: any) => db.generatedFiles.filter((g) => matchWhere(g, where)),
      create: async ({ data }: any) => {
        const g = { id: nextId("gf"), createdAt: new Date(), ...data };
        db.generatedFiles.push(g);
        return g;
      }
    },
    verificationToken: {
      findUnique: async ({ where }: any) => db.verificationTokens.find((v) => matchWhere(v, where)) || null,
      create: async ({ data }: any) => {
        const v = { id: nextId("vt"), createdAt: new Date(), ...data };
        db.verificationTokens.push(v);
        return v;
      },
      update: async ({ where, data }: any) => {
        const idx = db.verificationTokens.findIndex((v) => matchWhere(v, where));
        db.verificationTokens[idx] = applyData(db.verificationTokens[idx], data);
        return db.verificationTokens[idx];
      }
    }
  };

  return { mock: mock as unknown as PrismaClient, db };
}

describe("AETHER AI Full-Stack Backend Suite", () => {
  let app: ReturnType<typeof createApp>;
  let mem: ReturnType<typeof createInMemoryPrisma>;

  beforeEach(() => {
    mem = createInMemoryPrisma();
    setPrismaClient(mem.mock);
    app = createApp();
  });

  it("reports health status and provider capability flags", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.data.database.ok).toBe(true);
    expect(res.body.data.capabilities.executionSandbox).toBe(false);
  });

  it("enforces auth, registration, login, protected routes, and admin RBAC", async () => {
    const unauth = await request(app).get("/api/conversations");
    expect(unauth.status).toBe(401);

    const agent = request.agent(app);
    const reg = await agent.post("/api/auth/register").send({
      name: "Ada Lovelace",
      email: "ada@aether.ai",
      password: "StrongPassword123!"
    });
    expect(reg.status).toBe(201);
    expect(reg.body.data.user.email).toBe("ada@aether.ai");

    const dup = await agent.post("/api/auth/register").send({
      name: "Ada 2",
      email: "ada@aether.ai",
      password: "StrongPassword123!"
    });
    expect(dup.status).toBe(409);

    const me = await agent.get("/api/auth/me");
    expect(me.status).toBe(200);
    expect(me.body.data.user.role).toBe("USER");

    const forbiddenAdmin = await agent.get("/api/admin/overview");
    expect(forbiddenAdmin.status).toBe(403);

    // Promote user in DB and re-check admin access
    mem.db.users[0].role = "ADMIN";
    const adminOk = await agent.get("/api/admin/overview");
    expect(adminOk.status).toBe(200);
    expect(adminOk.body.data.metrics.totalUsers).toBe(1);
  });

  it("handles cross-origin CORS preflight without redirects and supports full register/login/session/logout flow for Vercel production origin", async () => {
    const vercelOrigin = "https://aether-ai-three-henna.vercel.app";

    const preflight = await request(app)
      .options("/api/auth/register")
      .set("Origin", vercelOrigin)
      .set("Access-Control-Request-Method", "POST")
      .set("Access-Control-Request-Headers", "Content-Type");

    expect(preflight.status).toBe(204);
    expect(preflight.headers["location"]).toBeUndefined();
    expect(preflight.headers["access-control-allow-origin"]).toBe(vercelOrigin);
    expect(preflight.headers["access-control-allow-credentials"]).toBe("true");
    expect(preflight.headers["access-control-allow-methods"]).toContain("POST");

    const agent = request.agent(app);
    const reg = await agent
      .post("/api/auth/register")
      .set("Origin", vercelOrigin)
      .send({
        name: "Prod Tester",
        email: "prodtest@aether.ai",
        password: "StrongPassword123!"
      });
    expect(reg.status).toBe(201);
    expect(reg.headers["access-control-allow-origin"]).toBe(vercelOrigin);
    expect(reg.headers["access-control-allow-credentials"]).toBe("true");
    expect(reg.headers["set-cookie"]?.[0]).toContain("HttpOnly");

    const me = await agent.get("/api/auth/me").set("Origin", vercelOrigin);
    expect(me.status).toBe(200);
    expect(me.body.data.user.email).toBe("prodtest@aether.ai");

    const logout = await agent.post("/api/auth/logout").set("Origin", vercelOrigin);
    expect(logout.status).toBe(200);

    const meAfterLogout = await agent.get("/api/auth/me").set("Origin", vercelOrigin);
    expect(meAfterLogout.status).toBe(401);

    const login = await agent
      .post("/api/auth/login")
      .set("Origin", vercelOrigin)
      .send({ email: "prodtest@aether.ai", password: "StrongPassword123!" });
    expect(login.status).toBe(200);

    const meAfterLogin = await agent.get("/api/auth/me").set("Origin", vercelOrigin);
    expect(meAfterLogin.status).toBe(200);
    expect(meAfterLogin.body.data.user.email).toBe("prodtest@aether.ai");
  });

  it("persists conversations, streams responses via mocked Gemini/OpenAI adapters, and blocks silent provider fallback", async () => {
    const agent = request.agent(app);
    await agent.post("/api/auth/register").send({
      name: "User One",
      email: "user1@aether.ai",
      password: "StrongPassword123!"
    });

    // Without API keys configured, explicit OpenAI selection must NOT silently switch to Gemini
    expect(() =>
      gateway.resolveSelection({
        userId: "usr_1",
        module: "chat",
        provider: "openai",
        model: "gpt-4o-mini",
        selectionPolicy: "explicit",
        messages: [{ role: "user", content: "Hello" }]
      })
    ).toThrow(/not configured/i);

    // Inject mock adapters on gateway instance for isolated provider/SSE testing
    const origGemini = (gateway as any).adapters.gemini;
    const origOpenai = (gateway as any).adapters.openai;
    (gateway as any).adapters.gemini = {
      providerId: "gemini",
      isConfigured: () => true,
      generate: async () => ({ content: "Gemini mock reply", inputTokens: 12, outputTokens: 8 }),
      stream: async function* () {
        yield { delta: "Hello " };
        yield { delta: "from Gemini!" };
        yield { inputTokens: 10, outputTokens: 6 };
      },
      healthCheck: async () => ({ provider: "gemini", configured: true, healthy: true, message: "mock" })
    };
    (gateway as any).adapters.openai = {
      providerId: "openai",
      isConfigured: () => true,
      generate: async () => ({ content: "OpenAI mock reply", inputTokens: 15, outputTokens: 9 }),
      stream: async function* () {
        yield { delta: "Hello from OpenAI!" };
        yield { inputTokens: 15, outputTokens: 9 };
      },
      healthCheck: async () => ({ provider: "openai", configured: true, healthy: true, message: "mock" })
    };

    try {
      const convRes = await agent.post("/api/conversations").send({
        title: "Architecture Chat",
        provider: "gemini",
        model: "gemini-3.5-flash-lite"
      });
      expect(convRes.status).toBe(201);
      const convId = convRes.body.data.conversation.id;

      const streamRes = await agent
        .post(`/api/conversations/${convId}/stream`)
        .send({ content: "Explain AETHER gateway", provider: "gemini", model: "gemini-3.5-flash-lite" });

      expect(streamRes.status).toBe(200);
      expect(streamRes.text).toContain("Hello ");
      expect(streamRes.text).toContain("from Gemini!");

      const detail = await agent.get(`/api/conversations/${convId}`);
      expect(detail.body.data.conversation.messages).toHaveLength(2);

      // Model switch to OpenAI + regenerate
      const regen = await agent
        .post(`/api/conversations/${convId}/regenerate`)
        .send({ provider: "openai", model: "gpt-4o-mini" });
      expect(regen.status).toBe(200);
      expect(regen.body.data.message.provider).toBe("openai");
      expect(regen.body.data.message.content).toBe("OpenAI mock reply");
      expect(mem.db.modelUsages.length).toBeGreaterThanOrEqual(2);
    } finally {
      (gateway as any).adapters.gemini = origGemini;
      (gateway as any).adapters.openai = origOpenai;
    }
  });

  it("enforces project isolation, path traversal guards, file upload validation, and sandbox boundary", async () => {
    const userA = request.agent(app);
    const userB = request.agent(app);

    await userA.post("/api/auth/register").send({
      name: "User A",
      email: "a@aether.ai",
      password: "Password123!"
    });
    await userB.post("/api/auth/register").send({
      name: "User B",
      email: "b@aether.ai",
      password: "Password123!"
    });

    const projRes = await userA.post("/api/projects").send({ name: "Secret Project" });
    expect(projRes.status).toBe(201);
    const projId = projRes.body.data.project.id;

    // User B cannot access User A's project
    const bAccess = await userB.get(`/api/projects/${projId}`);
    expect(bAccess.status).toBe(404);

    // Path traversal blocked
    const badPath = await userA
      .put(`/api/projects/${projId}/files`)
      .send({ path: "../../etc/passwd", content: "hack" });
    expect(badPath.status).toBe(400);

    // Coding sandbox execution returns unavailable when unconfigured
    const execRes = await userA.post("/api/coding/execute").send({
      projectId: projId,
      entryFile: "src/index.ts",
      command: "node src/index.ts"
    });
    expect(execRes.status).toBe(200);
    expect(execRes.body.data.execution.executed).toBe(false);

    // Upload validation rejects disallowed MIME
    const badUpload = await userA
      .post("/api/files/upload")
      .attach("file", Buffer.from("MZ"), { filename: "bad.exe", contentType: "application/x-msdownload" });
    expect(badUpload.status).toBe(400);

    const goodUpload = await userA
      .post("/api/files/upload")
      .attach("file", Buffer.from("hello world"), { filename: "notes.txt", contentType: "text/plain" });
    expect(goodUpload.status).toBe(201);
  });

  it("runs agent task lifecycle with explicit tool approval gates", async () => {
    const agentUser = request.agent(app);
    await agentUser.post("/api/auth/register").send({
      name: "Agent Operator",
      email: "op@aether.ai",
      password: "Password123!"
    });

    const projRes = await agentUser.post("/api/projects").send({ name: "Agent Target" });
    const projectId = projRes.body.data.project.id;

    const origGemini = (gateway as any).adapters.gemini;
    let callNum = 0;
    (gateway as any).adapters.gemini = {
      providerId: "gemini",
      isConfigured: () => true,
      generate: async () => {
        callNum++;
        if (callNum === 1) {
          return {
            content: JSON.stringify({
              analysis: "Need to create output file",
              steps: [
                {
                  title: "Create summary file",
                  description: "Write validated file into project",
                  toolName: "propose_file_edit",
                  toolInput: { path: "docs/summary.md", content: "# Agent Summary\nVerified." }
                }
              ]
            }),
            inputTokens: 20,
            outputTokens: 30
          };
        }
        return { content: "Task verified and completed.", inputTokens: 10, outputTokens: 10 };
      },
      stream: async function* () {},
      healthCheck: async () => ({ provider: "gemini", configured: true, healthy: true, message: "mock" })
    };

    try {
      const taskRes = await agentUser.post("/api/agents/tasks").send({
        agentSlug: "coding-agent",
        title: "Write docs summary",
        objective: "Create docs/summary.md",
        projectId
      });
      expect(taskRes.status).toBe(201);
      expect(taskRes.body.data.task.status).toBe("AWAITING_APPROVAL");
      const taskId = taskRes.body.data.task.id;
      const toolRunId = taskRes.body.data.task.toolRuns[0].id;

      const approveRes = await agentUser
        .post(`/api/agents/tasks/${taskId}/tools/${toolRunId}`)
        .send({ decision: "approve" });
      expect(approveRes.status).toBe(200);
      expect(approveRes.body.data.task.status).toBe("COMPLETED");
      expect(approveRes.body.data.task.toolRuns[0].status).toBe("EXECUTED");
    } finally {
      (gateway as any).adapters.gemini = origGemini;
    }
  });
});
