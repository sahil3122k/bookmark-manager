import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { ensureTestDatabaseMigrated, execute, resetDatabase, testPrisma } from "./helpers.ts";

beforeAll(() => {
  ensureTestDatabaseMigrated();
});

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await testPrisma.$disconnect();
});

const CREATE_BOOKMARK = /* GraphQL */ `
  mutation ($input: CreateBookmarkInput!) {
    createBookmark(input: $input) {
      id
      title
      url
      tags
      folder {
        id
      }
    }
  }
`;

describe("Bookmark mutations", () => {
  it("creates a bookmark with tags, unfiled by default", async () => {
    const res = await execute(CREATE_BOOKMARK, {
      input: { title: "Example", url: "https://example.com", tags: ["news"] },
    });
    expect(res.errors).toBeUndefined();
    expect(res.data?.createBookmark).toMatchObject({
      title: "Example",
      url: "https://example.com",
      tags: ["news"],
      folder: null,
    });
  });

  it("rejects an invalid URL", async () => {
    const res = await execute(CREATE_BOOKMARK, {
      input: { title: "Bad", url: "not-a-url" },
    });
    expect(res.data?.createBookmark).toBeNull();
    expect(res.errors?.[0]?.extensions?.code).toBe("BAD_USER_INPUT");
  });

  it("returns NOT_FOUND when creating into a nonexistent folder", async () => {
    const res = await execute(CREATE_BOOKMARK, {
      input: { title: "Orphan", url: "https://example.com", folderId: "missing-folder" },
    });
    expect(res.errors?.[0]?.extensions?.code).toBe("NOT_FOUND");
  });

  it("moves a bookmark between folders", async () => {
    const folderA = await testPrisma.folder.create({ data: { name: "A" } });
    const folderB = await testPrisma.folder.create({ data: { name: "B" } });
    const bookmark = await testPrisma.bookmark.create({
      data: { title: "Movable", url: "https://example.com", folderId: folderA.id },
    });

    const res = await execute(
      /* GraphQL */ `
        mutation ($id: ID!, $folderId: ID) {
          moveBookmark(id: $id, folderId: $folderId) {
            folder {
              id
            }
          }
        }
      `,
      { id: bookmark.id, folderId: folderB.id },
    );
    expect(res.errors).toBeUndefined();
    expect((res.data?.moveBookmark as any).folder.id).toBe(folderB.id);
  });

  it("unfiles a bookmark when moved to folderId: null", async () => {
    const folder = await testPrisma.folder.create({ data: { name: "A" } });
    const bookmark = await testPrisma.bookmark.create({
      data: { title: "Movable", url: "https://example.com", folderId: folder.id },
    });

    const res = await execute(
      /* GraphQL */ `
        mutation ($id: ID!, $folderId: ID) {
          moveBookmark(id: $id, folderId: $folderId) {
            folder {
              id
            }
          }
        }
      `,
      { id: bookmark.id, folderId: null },
    );
    expect(res.errors).toBeUndefined();
    expect((res.data?.moveBookmark as any).folder).toBeNull();
  });

  it("deletes a bookmark", async () => {
    const bookmark = await testPrisma.bookmark.create({
      data: { title: "Bye", url: "https://example.com" },
    });
    const res = await execute(
      /* GraphQL */ `
        mutation ($id: ID!) {
          deleteBookmark(id: $id)
        }
      `,
      { id: bookmark.id },
    );
    expect(res.data?.deleteBookmark).toBe(true);
    expect(await testPrisma.bookmark.findUnique({ where: { id: bookmark.id } })).toBeNull();
  });
});

describe("Bookmark search and pagination", () => {
  it("searches bookmarks by title, case-insensitively", async () => {
    await testPrisma.bookmark.createMany({
      data: [
        { title: "Learning GraphQL", url: "https://example.com/1" },
        { title: "Learning Rust", url: "https://example.com/2" },
        { title: "Cooking pasta", url: "https://example.com/3" },
      ],
    });

    const res = await execute(
      /* GraphQL */ `
        query ($search: String) {
          bookmarks(search: $search) {
            totalCount
            edges {
              node {
                title
              }
            }
          }
        }
      `,
      { search: "learning" },
    );

    expect(res.errors).toBeUndefined();
    const data = res.data?.bookmarks as any;
    expect(data.totalCount).toBe(2);
    const titles = data.edges.map((e: any) => e.node.title).sort();
    expect(titles).toEqual(["Learning GraphQL", "Learning Rust"]);
  });

  it("paginates through all bookmarks using cursors without gaps or duplicates", async () => {
    const titles = Array.from({ length: 25 }, (_, i) => `Bookmark ${String(i).padStart(2, "0")}`);
    // Insert sequentially so createdAt ordering (our sort key) is deterministic.
    for (const title of titles) {
      await testPrisma.bookmark.create({ data: { title, url: "https://example.com" } });
    }

    const PAGE_QUERY = /* GraphQL */ `
      query ($after: String) {
        bookmarks(first: 10, after: $after) {
          pageInfo {
            hasNextPage
            endCursor
          }
          edges {
            node {
              id
              title
            }
          }
        }
      }
    `;

    const seen: string[] = [];
    let after: string | null | undefined = undefined;
    let pages = 0;

    while (true) {
      const res = await execute(PAGE_QUERY, { after });
      expect(res.errors).toBeUndefined();
      const data = res.data?.bookmarks as any;
      seen.push(...data.edges.map((e: any) => e.node.id));
      pages += 1;
      if (!data.pageInfo.hasNextPage) break;
      after = data.pageInfo.endCursor;
      expect(pages).toBeLessThan(10); // safety net against an infinite loop
    }

    expect(pages).toBe(3); // 10 + 10 + 5
    expect(seen).toHaveLength(25);
    expect(new Set(seen).size).toBe(25); // no duplicates across pages
  });

  it("rejects a malformed cursor", async () => {
    const res = await execute(
      /* GraphQL */ `
        query ($after: String) {
          bookmarks(after: $after) {
            totalCount
          }
        }
      `,
      { after: "!!!not-a-cursor!!!" },
    );
    expect(res.errors?.[0]?.extensions?.code).toBe("BAD_USER_INPUT");
  });
});
