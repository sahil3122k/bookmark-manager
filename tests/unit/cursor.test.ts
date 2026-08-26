import { describe, expect, it } from "bun:test";
import { decodeCursor, encodeCursor } from "../../src/lib/cursor.ts";
import { ValidationError } from "../../src/lib/errors.ts";

describe("cursor encode/decode", () => {
  it("round-trips an id", () => {
    const id = "clx123abc456";
    expect(decodeCursor(encodeCursor(id))).toBe(id);
  });

  it("produces an opaque, non-guessable string", () => {
    const cursor = encodeCursor("some-id");
    expect(cursor).not.toContain("some-id");
  });

  it("rejects garbage cursors", () => {
    expect(() => decodeCursor("not-valid-base64!!!")).toThrow(ValidationError);
  });

  it("rejects well-formed base64 that doesn't decode to our shape", () => {
    const bogus = Buffer.from("totally:unrelated", "utf8").toString("base64");
    expect(() => decodeCursor(bogus)).toThrow(ValidationError);
  });
});
