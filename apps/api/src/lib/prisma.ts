import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  __aetherPrisma?: PrismaClient;
};

let activePrisma: PrismaClient | null = null;

export function getPrisma(): PrismaClient {
  if (activePrisma) return activePrisma;
  if (!globalForPrisma.__aetherPrisma) {
    globalForPrisma.__aetherPrisma = new PrismaClient({
      log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"]
    });
  }
  activePrisma = globalForPrisma.__aetherPrisma;
  return activePrisma;
}

export function setPrismaClient(client: PrismaClient): void {
  activePrisma = client;
}

export async function checkDatabaseHealth(): Promise<{ ok: boolean; error?: string }> {
  try {
    await getPrisma().$queryRaw`SELECT 1`;
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Database connection failed"
    };
  }
}
