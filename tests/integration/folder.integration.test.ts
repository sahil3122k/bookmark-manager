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

const CREATE_FOLDER = /* GraphQL */ `
  mutation CreateFolder($input: CreateFolderInput!) {
    createFolder(input: $input) {
      id
      name
      bookmarkCount
    }
  }
`;

describe("Folder mutations", () => {
  it("creates a folder", async () => {
    const res = await execute(CREATE_FOLDER, { input: { name: "Work" } });
    expect(res.errors).toBeUndefined();
    expect(res.data?.createFolder).toMatchObject({ name: "Work", bookmarkCount: 0 });
  });

  it("rejects an empty folder name with a BAD_USER_INPUT error", async () => {
    const res = await execute(CREATE_FOLDER, { input: { name: "   " } });
    expect(res.data?.createFolder).toBeNull();
    expect(res.errors?.[0]?.extensions?.code).toBe("BAD_USER_INPUT");
  });

  it("updates a folder's name", async () => {
    const folder = await testPrisma.folder.create({ data: { name: "Old Name" } });
    const res = await execute(
      /* GraphQL */ `
        mutation ($id: ID!, $input: UpdateFolderInput!) {
          updateFolder(id: $id, input: $input) {
            id
            name
          }
        }
      `,
      { id: folder.id, input: { name: "New Name" } },
    );
    expect(res.errors).toBeUndefined();
    expect(res.data?.updateFolder).toMatchObject({ id: folder.id, name: "New Name" });
  });

  it("returns NOT_FOUND when updating a nonexistent folder", async () => {
    const res = await execute(
      /* GraphQL */ `
        mutation ($id: ID!, $input: UpdateFolderInput!) {
          updateFolder(id: $id, input: $input) {
            id
          }
        }
      `,
      { id: "does-not-exist", input: { name: "X" } },
    );
    expect(res.errors?.[0]?.extensions?.code).toBe("NOT_FOUND");
  });

  it("deleting a folder unfiles its bookmarks instead of deleting them", async () => {
    const folder = await testPrisma.folder.create({ data: { name: "Temp" } });
    const bookmark = await testPrisma.bookmark.create({
      data: { title: "Keep me", url: "https://example.com", folderId: folder.id },
    });

    const res = await execute(
      /* GraphQL */ `
        mutation ($id: ID!) {
          deleteFolder(id: $id)
        }
      `,
      { id: folder.id },
    );
    expect(res.errors).toBeUndefined();
    expect(res.data?.deleteFolder).toBe(true);

    const survivor = await testPrisma.bookmark.findUnique({ where: { id: bookmark.id } });
    expect(survivor).not.toBeNull();
    expect(survivor?.folderId).toBeNull();
  });
});

describe("Folder queries", () => {
  it("fetches a folder with its nested, paginated bookmarks", async () => {
    const folder = await testPrisma.folder.create({ data: { name: "Nested" } });
    await testPrisma.bookmark.createMany({
      data: [
        { title: "One", url: "https://example.com/1", folderId: folder.id },
        { title: "Two", url: "https://example.com/2", folderId: folder.id },
        { title: "Three", url: "https://example.com/3", folderId: folder.id },
      ],
    });
    // Bookmark in a different folder should never show up here.
    const other = await testPrisma.folder.create({ data: { name: "Other" } });
    await testPrisma.bookmark.create({
      data: { title: "Elsewhere", url: "https://example.com/x", folderId: other.id },
    });

    const res = await execute(
      /* GraphQL */ `
        query ($id: ID!) {
          folder(id: $id) {
            name
            bookmarkCount
            bookmarks(first: 2) {
              totalCount
              pageInfo {
                hasNextPage
                endCursor
              }
              edges {
                node {
                  title
                }
              }
            }
          }
        }
      `,
      { id: folder.id },
    );

    expect(res.errors).toBeUndefined();
    const data = res.data?.folder as any;
    expect(data.bookmarkCount).toBe(3);
    expect(data.bookmarks.totalCount).toBe(3);
    expect(data.bookmarks.edges).toHaveLength(2);
    expect(data.bookmarks.pageInfo.hasNextPage).toBe(true);
  });

  it("returns null for a nonexistent folder without erroring", async () => {
    const res = await execute(
      /* GraphQL */ `
        query ($id: ID!) {
          folder(id: $id) {
            id
          }
        }
      `,
      { id: "missing" },
    );
    expect(res.errors).toBeUndefined();
    expect(res.data?.folder).toBeNull();
  });
});
