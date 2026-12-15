import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  prismaPragmaInitialized?: boolean;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

/**
 * Enable SQLite WAL mode and busy timeout once per process so API routes and
 * the background delivery worker do not contend on database locks.
 */
export async function ensureSqlitePragmas(): Promise<void> {
  if (globalForPrisma.prismaPragmaInitialized) return;
  globalForPrisma.prismaPragmaInitialized = true;
  try {
    await prisma.$queryRawUnsafe("PRAGMA journal_mode = WAL;");
    await prisma.$queryRawUnsafe("PRAGMA busy_timeout = 5000;");
  } catch {
    // Non-SQLite or test environments may ignore PRAGMA statements.
  }
}
