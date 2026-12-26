import { describe, expect, it } from "bun:test";
import {
  isValidUrl,
  validateCreateBookmarkInput,
  validateFolderName,
  validatePaginationArgs,
  validateUpdateBookmarkInput,
} from "../../src/lib/validation.ts";
import { ValidationError } from "../../src/lib/errors.ts";

describe("validateFolderName", () => {
  it("trims and accepts a valid name", () => {
    expect(validateFolderName("  Work  ")).toBe("Work");
  });

  it("rejects empty names", () => {
    expect(() => validateFolderName("   ")).toThrow(ValidationError);
  });

  it("rejects non-string names", () => {
    expect(() => validateFolderName(123)).toThrow(ValidationError);
  });

  it("rejects names over 100 characters", () => {
    expect(() => validateFolderName("a".repeat(101))).toThrow(ValidationError);
  });
});

describe("isValidUrl", () => {
  it("accepts http and https URLs", () => {
    expect(isValidUrl("https://example.com")).toBe(true);
    expect(isValidUrl("http://example.com/path?query=1")).toBe(true);
  });

  it("rejects non-http(s) protocols", () => {
    expect(isValidUrl("ftp://example.com")).toBe(false);
    expect(isValidUrl("javascript:alert(1)")).toBe(false);
  });

  it("rejects malformed strings", () => {
    expect(isValidUrl("not a url")).toBe(false);
    expect(isValidUrl("")).toBe(false);
  });
});

describe("validateCreateBookmarkInput", () => {
  it("returns cleaned fields for valid input", () => {
    const result = validateCreateBookmarkInput({
      title: "  My Bookmark  ",
      url: "https://example.com",
      tags: ["  Tag1 ", "tag2", "TAG1"],
    });
    expect(result.title).toBe("My Bookmark");
    expect(result.url).toBe("https://example.com");
    // de-duplicated case-insensitively, first-seen casing kept
    expect(result.tags).toEqual(["Tag1", "tag2"]);
  });

  it("defaults tags to an empty array", () => {
    const result = validateCreateBookmarkInput({ title: "Title", url: "https://example.com" });
    expect(result.tags).toEqual([]);
  });

  it("throws with field errors for missing title and bad url", () => {
    try {
      validateCreateBookmarkInput({ title: "", url: "not-a-url" });
      throw new Error("expected validateCreateBookmarkInput to throw");
    } catch (err) {
      expect(err).toBeInstanceOf(ValidationError);
      const gqlError = err as ValidationError;
      expect(gqlError.extensions.code).toBe("BAD_USER_INPUT");
      const fieldErrors = gqlError.extensions.fieldErrors as Record<string, string>;
      expect(fieldErrors.title).toBeTruthy();
      expect(fieldErrors.url).toBeTruthy();
    }
  });

  it("rejects too many tags", () => {
    const tooMany = Array.from({ length: 21 }, (_, i) => `tag${i}`);
    expect(() =>
      validateCreateBookmarkInput({ title: "T", url: "https://example.com", tags: tooMany }),
    ).toThrow(ValidationError);
  });
});

describe("validateUpdateBookmarkInput", () => {
  it("allows partial updates", () => {
    const result = validateUpdateBookmarkInput({ title: "New Title" });
    expect(result).toEqual({ title: "New Title" });
  });

  it("throws when no fields are provided", () => {
    expect(() => validateUpdateBookmarkInput({})).toThrow(ValidationError);
  });

  it("throws when a provided field is invalid", () => {
    expect(() => validateUpdateBookmarkInput({ url: "nope" })).toThrow(ValidationError);
  });
});

describe("validatePaginationArgs", () => {
  it("defaults to 20 when not provided", () => {
    expect(validatePaginationArgs(undefined)).toBe(20);
  });

  it("accepts a valid page size", () => {
    expect(validatePaginationArgs(5)).toBe(5);
  });

  it("rejects zero, negative, non-integer, and over-max values", () => {
    expect(() => validatePaginationArgs(0)).toThrow(ValidationError);
    expect(() => validatePaginationArgs(-1)).toThrow(ValidationError);
    expect(() => validatePaginationArgs(1.5)).toThrow(ValidationError);
    expect(() => validatePaginationArgs(101)).toThrow(ValidationError);
  });
});

describe("validateUpdateBookmarkInput URL length", () => {
  it("rejects a URL longer than 2048 characters", () => {
    const url = `https://example.com/${"a".repeat(2048)}`;
    expect(() => validateUpdateBookmarkInput({ url })).toThrow("Invalid bookmark input.");
  });
});
