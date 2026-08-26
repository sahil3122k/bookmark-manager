import type { Bookmark } from "@prisma/client";
import type { GraphQLContext } from "../graphql/context.ts";
import { NotFoundError, ValidationError } from "../lib/errors.ts";
import {
  validateCreateBookmarkInput,
  validateUpdateBookmarkInput,
} from "../lib/validation.ts";
import { paginateBookmarks, type PaginateBookmarksArgs } from "../lib/bookmarkQueries.ts";

async function requireBookmark(prisma: GraphQLContext["prisma"], id: string): Promise<Bookmark> {
  const bookmark = await prisma.bookmark.findUnique({ where: { id } });
  if (!bookmark) throw new NotFoundError("Bookmark", id);
  return bookmark;
}

async function assertFolderExists(prisma: GraphQLContext["prisma"], folderId: string) {
  const folder = await prisma.folder.findUnique({ where: { id: folderId } });
  if (!folder) throw new NotFoundError("Folder", folderId);
}

export const bookmarkQueries = {
  bookmark: async (_parent: unknown, args: { id: string }, ctx: GraphQLContext) => {
    return ctx.prisma.bookmark.findUnique({ where: { id: args.id } });
  },

  bookmarks: async (_parent: unknown, args: PaginateBookmarksArgs, ctx: GraphQLContext) => {
    return paginateBookmarks(ctx.prisma, args);
  },
};

export const bookmarkMutations = {
  createBookmark: async (
    _parent: unknown,
    args: {
      input: { title: string; url: string; tags?: string[] | null; folderId?: string | null };
    },
    ctx: GraphQLContext,
  ) => {
    const { title, url, tags } = validateCreateBookmarkInput(args.input);

    if (args.input.folderId) {
      await assertFolderExists(ctx.prisma, args.input.folderId);
    }

    return ctx.prisma.bookmark.create({
      data: {
        title,
        url,
        tags,
        folderId: args.input.folderId ?? null,
      },
    });
  },

  updateBookmark: async (
    _parent: unknown,
    args: { id: string; input: { title?: string; url?: string; tags?: string[] | null } },
    ctx: GraphQLContext,
  ) => {
    await requireBookmark(ctx.prisma, args.id);
    const data = validateUpdateBookmarkInput(args.input);
    return ctx.prisma.bookmark.update({ where: { id: args.id }, data });
  },

  deleteBookmark: async (_parent: unknown, args: { id: string }, ctx: GraphQLContext) => {
    await requireBookmark(ctx.prisma, args.id);
    await ctx.prisma.bookmark.delete({ where: { id: args.id } });
    return true;
  },

  moveBookmark: async (
    _parent: unknown,
    args: { id: string; folderId?: string | null },
    ctx: GraphQLContext,
  ) => {
    await requireBookmark(ctx.prisma, args.id);

    if (args.folderId) {
      await assertFolderExists(ctx.prisma, args.folderId);
    } else if (args.folderId === undefined) {
      throw new ValidationError("`folderId` must be provided (use null to unfile).", {
        folderId: "Required — pass null to move a bookmark out of all folders.",
      });
    }

    return ctx.prisma.bookmark.update({
      where: { id: args.id },
      data: { folderId: args.folderId ?? null },
    });
  },
};

export const bookmarkFieldResolvers = {
  folder: async (parent: Bookmark, _args: unknown, ctx: GraphQLContext) => {
    if (!parent.folderId) return null;
    return ctx.prisma.folder.findUnique({ where: { id: parent.folderId } });
  },
};
