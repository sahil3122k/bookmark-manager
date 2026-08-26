import { GraphQLScalarType, Kind } from "graphql";
import { ValidationError } from "../lib/errors.ts";

export const DateTimeScalar = new GraphQLScalarType({
  name: "DateTime",
  description: "ISO-8601 encoded date-time string.",
  serialize(value) {
    if (value instanceof Date) return value.toISOString();
    if (typeof value === "string") return new Date(value).toISOString();
    throw new ValidationError("DateTime cannot represent an invalid value.");
  },
  parseValue(value) {
    if (typeof value !== "string") {
      throw new ValidationError("DateTime must be a string.");
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      throw new ValidationError("DateTime must be a valid ISO-8601 string.");
    }
    return date;
  },
  parseLiteral(ast) {
    if (ast.kind !== Kind.STRING) {
      throw new ValidationError("DateTime must be a string.");
    }
    const date = new Date(ast.value);
    if (Number.isNaN(date.getTime())) {
      throw new ValidationError("DateTime must be a valid ISO-8601 string.");
    }
    return date;
  },
});
