import type { Prisma, PrismaClient } from "@prisma/client";
import { decodeCursor, encodeCursor } from "./cursor.ts";
import { validatePaginationArgs } from "./validation.ts";

export interface PaginateBookmarksArgs {
  first?: number | null;
  after?: string | null;
  search?: string | null;
  folderId?: string | null;
}

/**
 * Cursor-paginates bookmarks ordered by (createdAt desc, id desc), optionally
 * scoped to a folder and/or filtered by a case-insensitive title search.
 *
 * Shared by the top-level `Query.bookmarks` and the nested `Folder.bookmarks`
 * field resolver so both stay consistent.
 */
export async function paginateBookmarks(prisma: PrismaClient, args: PaginateBookmarksArgs) {
  const take = validatePaginationArgs(args.first ?? undefined);

  const where: Prisma.BookmarkWhereInput = {};
  if (args.folderId !== undefined) {
    where.folderId = args.folderId;
  }
  if (args.search) {
    where.title = { contains: args.search, mode: "insensitive" };
  }

  const orderBy: Prisma.BookmarkOrderByWithRelationInput[] = [
    { createdAt: "desc" },
    { id: "desc" },
  ];

  const queryArgs: Prisma.BookmarkFindManyArgs = {
    where,
    orderBy,
    // Fetch one extra row to know whether there's a next page without a
    // separate count query on every request.
    take: take + 1,
  };

  if (args.after) {
    const cursorId = decodeCursor(args.after);
    queryArgs.cursor = { id: cursorId };
    queryArgs.skip = 1; // skip the cursor row itself
  }

  const [rows, totalCount] = await Promise.all([
    prisma.bookmark.findMany(queryArgs),
    prisma.bookmark.count({ where }),
  ]);

  const hasNextPage = rows.length > take;
  const page = hasNextPage ? rows.slice(0, take) : rows;

  const edges = page.map((node: (typeof page)[number]) => ({
    cursor: encodeCursor(node.id),
    node,
  }));

  return {
    edges,
    pageInfo: {
      hasNextPage,
      endCursor: edges.length > 0 ? edges[edges.length - 1]!.cursor : null,
    },
    totalCount,
  };
}
