import { PrismaClient } from "@prisma/client";

// A single PrismaClient instance is reused across the process. In dev mode
// with `--watch`, this is stashed on `globalThis` so hot-reloads don't leak
// connections by creating a fresh client (and a fresh connection pool) on
// every file change.
const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
