import { GraphQLError } from "graphql";

/**
 * Error codes exposed to clients via `extensions.code`. Keeping this as a
 * closed set makes it easy for API consumers to branch on error type
 * instead of parsing message strings.
 */
export type ErrorCode =
  | "BAD_USER_INPUT"
  | "NOT_FOUND"
  | "INTERNAL_SERVER_ERROR";

export class AppError extends GraphQLError {
  constructor(message: string, code: ErrorCode, extra?: Record<string, unknown>) {
    super(message, {
      extensions: {
        code,
        ...extra,
      },
    });
  }
}

export class ValidationError extends AppError {
  constructor(message: string, fieldErrors?: Record<string, string>) {
    super(message, "BAD_USER_INPUT", fieldErrors ? { fieldErrors } : undefined);
  }
}

export class NotFoundError extends AppError {
  constructor(entity: string, id: string) {
    super(`${entity} with id "${id}" was not found.`, "NOT_FOUND", { entity, id });
  }
}
