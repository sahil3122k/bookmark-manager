import { ValidationError } from "./errors.ts";

const MAX_NAME_LENGTH = 100;
const MAX_TITLE_LENGTH = 200;
const MAX_URL_LENGTH = 2048;
const MAX_TAG_LENGTH = 40;
const MAX_TAGS = 20;

/** Collects field-level problems and throws a single ValidationError at the end,
 * so a client fixing multiple fields at once sees all the problems in one round trip. */
class Validator {
  private errors: Record<string, string> = {};

  fail(field: string, message: string) {
    if (!this.errors[field]) this.errors[field] = message;
  }

  throwIfInvalid(summary: string) {
    if (Object.keys(this.errors).length > 0) {
      throw new ValidationError(summary, this.errors);
    }
  }
}

export function validateFolderName(name: unknown): string {
  const v = new Validator();

  if (typeof name !== "string") {
    v.fail("name", "Folder name is required and must be a string.");
    v.throwIfInvalid("Invalid folder name.");
  }

  const trimmed = (name as string).trim();

  if (trimmed.length === 0) {
    v.fail("name", "Folder name cannot be empty.");
  } else if (trimmed.length > MAX_NAME_LENGTH) {
    v.fail("name", `Folder name must be at most ${MAX_NAME_LENGTH} characters.`);
  }

  v.throwIfInvalid("Invalid folder name.");
  return trimmed;
}

export function isValidUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export interface CreateBookmarkInput {
  title: string;
  url: string;
  tags?: string[] | null;
  folderId?: string | null;
}

export interface ValidatedBookmarkFields {
  title: string;
  url: string;
  tags: string[];
}

function validateTags(tags: unknown, v: Validator): string[] {
  if (tags === undefined || tags === null) return [];

  if (!Array.isArray(tags)) {
    v.fail("tags", "Tags must be an array of strings.");
    return [];
  }

  if (tags.length > MAX_TAGS) {
    v.fail("tags", `A bookmark can have at most ${MAX_TAGS} tags.`);
  }

  const cleaned: string[] = [];
  for (const tag of tags) {
    if (typeof tag !== "string" || tag.trim().length === 0) {
      v.fail("tags", "Each tag must be a non-empty string.");
      continue;
    }
    if (tag.length > MAX_TAG_LENGTH) {
      v.fail("tags", `Tags must be at most ${MAX_TAG_LENGTH} characters.`);
      continue;
    }
    cleaned.push(tag.trim());
  }

  // De-duplicate case-insensitively while preserving first-seen casing.
  const seen = new Set<string>();
  const deduped: string[] = [];
  for (const tag of cleaned) {
    const key = tag.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      deduped.push(tag);
    }
  }
  return deduped;
}

export function validateCreateBookmarkInput(input: {
  title: unknown;
  url: unknown;
  tags?: unknown;
}): ValidatedBookmarkFields {
  const v = new Validator();

  let title = "";
  if (typeof input.title !== "string" || input.title.trim().length === 0) {
    v.fail("title", "Title is required and cannot be empty.");
  } else if (input.title.trim().length > MAX_TITLE_LENGTH) {
    v.fail("title", `Title must be at most ${MAX_TITLE_LENGTH} characters.`);
  } else {
    title = input.title.trim();
  }

  let url = "";
  if (typeof input.url !== "string" || input.url.trim().length === 0) {
    v.fail("url", "URL is required and cannot be empty.");
  } else if (input.url.trim().length > MAX_URL_LENGTH) {
    v.fail("url", `URL must be at most ${MAX_URL_LENGTH} characters.`);
  } else if (!isValidUrl(input.url.trim())) {
    v.fail("url", "URL must be a valid http(s) URL, e.g. https://example.com.");
  } else {
    url = input.url.trim();
  }

  const tags = validateTags(input.tags, v);

  v.throwIfInvalid("Invalid bookmark input.");
  return { title, url, tags };
}

export function validateUpdateBookmarkInput(input: {
  title?: unknown;
  url?: unknown;
  tags?: unknown;
}): Partial<ValidatedBookmarkFields> {
  const v = new Validator();
  const result: Partial<ValidatedBookmarkFields> = {};

  if (input.title !== undefined) {
    if (typeof input.title !== "string" || input.title.trim().length === 0) {
      v.fail("title", "Title cannot be empty.");
    } else if (input.title.trim().length > MAX_TITLE_LENGTH) {
      v.fail("title", `Title must be at most ${MAX_TITLE_LENGTH} characters.`);
    } else {
      result.title = input.title.trim();
    }
  }

  if (input.url !== undefined) {
    if (typeof input.url !== "string" || input.url.trim().length === 0) {
      v.fail("url", "URL cannot be empty.");
    } else if (input.url.trim().length > MAX_URL_LENGTH) {
      v.fail("url", `URL must be at most ${MAX_URL_LENGTH} characters.`);
    } else if (!isValidUrl(input.url.trim())) {
      v.fail("url", "URL must be a valid http(s) URL, e.g. https://example.com.");
    } else {
      result.url = input.url.trim();
    }
  }

  if (input.tags !== undefined) {
    result.tags = validateTags(input.tags, v);
  }

  v.throwIfInvalid("Invalid bookmark input.");

  if (Object.keys(result).length === 0) {
    throw new ValidationError("At least one field must be provided to update.", {
      input: "Provide at least one of: title, url, tags.",
    });
  }

  return result;
}

export function validatePaginationArgs(first: unknown): number {
  const DEFAULT_PAGE_SIZE = 20;
  const MAX_PAGE_SIZE = 100;

  if (first === undefined || first === null) return DEFAULT_PAGE_SIZE;

  if (typeof first !== "number" || !Number.isInteger(first)) {
    throw new ValidationError("`first` must be an integer.", { first: "Must be an integer." });
  }
  if (first <= 0) {
    throw new ValidationError("`first` must be greater than 0.", { first: "Must be > 0." });
  }
  if (first > MAX_PAGE_SIZE) {
    throw new ValidationError(`\`first\` cannot exceed ${MAX_PAGE_SIZE}.`, {
      first: `Must be <= ${MAX_PAGE_SIZE}.`,
    });
  }
  return first;
}
