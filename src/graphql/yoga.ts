import { createYoga } from "graphql-yoga";
import { schema } from "./schema.ts";
import { createContext } from "./context.ts";
import { AppError } from "../lib/errors.ts";

export function buildYoga() {
  return createYoga({
    schema,
    context: createContext,
    graphqlEndpoint: "/graphql",
    // Don't leak internal error details (stack traces, raw Prisma/db errors)
    // to clients. AppError subclasses are already client-safe and pass
    // through unchanged; anything else becomes a generic message.
    maskedErrors: {
      maskError(error, message) {
        const original = (error as { originalError?: unknown })?.originalError ?? error;
        if (original instanceof AppError) {
          return original;
        }
        console.error(error);
        return new AppError(message, "INTERNAL_SERVER_ERROR");
      },
    },
  });
}
