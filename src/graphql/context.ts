import type { PrismaClient } from "@prisma/client";
import { prisma } from "../lib/prisma.ts";

export interface GraphQLContext {
  prisma: PrismaClient;
}

export function createContext(): GraphQLContext {
  return { prisma };
}
