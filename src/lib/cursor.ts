import { ValidationError } from "./errors.ts";

/**
 * Bookmarks are always ordered by (createdAt desc, id desc). The cursor just
 * needs to identify a unique row for Prisma's native cursor pagination, so we
 * encode the id — Prisma looks that row up, then continues in the same
 * orderBy direction from there. Encoding as base64 keeps the cursor opaque
 * to clients (they shouldn't rely on its internal shape).
 */
export function encodeCursor(id: string): string {
  return Buffer.from(`bookmark:${id}`, "utf8").toString("base64");
}

export function decodeCursor(cursor: string): string {
  let decoded: string;
  try {
    decoded = Buffer.from(cursor, "base64").toString("utf8");
  } catch {
    throw new ValidationError("Invalid cursor.", { after: "Cursor could not be decoded." });
  }

  const [prefix, id] = decoded.split(":");
  if (prefix !== "bookmark" || !id) {
    throw new ValidationError("Invalid cursor.", { after: "Cursor is malformed." });
  }
  return id;
}
