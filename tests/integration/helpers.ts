import { execSync } from "node:child_process";
import { graphql, type ExecutionResult } from "graphql";
import { PrismaClient } from "@prisma/client";
import { schema } from "../../src/graphql/schema.ts";
import type { GraphQLContext } from "../../src/graphql/context.ts";

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://postgres:postgres@localhost:5433/bookmark_manager_test?schema=public";

let migrated = false;

/**
 * Applies pending Prisma migrations to the test database. Runs once per test
 * process. Requires `docker compose up -d postgres-test` (see README) to
 * already be running — this only manages the schema, not the container.
 */
export function ensureTestDatabaseMigrated() {
  if (migrated) return;
  execSync("bunx prisma migrate deploy", {
    env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
    stdio: "inherit",
  });
  migrated = true;
}

export const testPrisma = new PrismaClient({
  datasources: { db: { url: TEST_DATABASE_URL } },
});

export async function resetDatabase() {
  // Order matters: bookmarks reference folders.
  await testPrisma.bookmark.deleteMany();
  await testPrisma.folder.deleteMany();
}

const context: GraphQLContext = { prisma: testPrisma };

/** Executes a GraphQL operation directly against the schema (no HTTP hop). */
export async function execute<T = Record<string, unknown>>(
  source: string,
  variableValues?: Record<string, unknown>,
): Promise<ExecutionResult<T>> {
  return graphql({
    schema,
    source,
    contextValue: context,
    variableValues,
  }) as Promise<ExecutionResult<T>>;
}
