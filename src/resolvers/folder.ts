import type { Folder } from "@prisma/client";
import type { GraphQLContext } from "../graphql/context.ts";
import { NotFoundError } from "../lib/errors.ts";
import { validateFolderName } from "../lib/validation.ts";
import { paginateBookmarks, type PaginateBookmarksArgs } from "../lib/bookmarkQueries.ts";

async function requireFolder(prisma: GraphQLContext["prisma"], id: string): Promise<Folder> {
  const folder = await prisma.folder.findUnique({ where: { id } });
  if (!folder) throw new NotFoundError("Folder", id);
  return folder;
}

export const folderQueries = {
  folder: async (_parent: unknown, args: { id: string }, ctx: GraphQLContext) => {
    return ctx.prisma.folder.findUnique({ where: { id: args.id } });
  },

  folders: async (_parent: unknown, _args: unknown, ctx: GraphQLContext) => {
    return ctx.prisma.folder.findMany({ orderBy: [{ createdAt: "desc" }] });
  },
};

export const folderMutations = {
  createFolder: async (
    _parent: unknown,
    args: { input: { name: string } },
    ctx: GraphQLContext,
  ) => {
    const name = validateFolderName(args.input.name);
    return ctx.prisma.folder.create({ data: { name } });
  },

  updateFolder: async (
    _parent: unknown,
    args: { id: string; input: { name: string } },
    ctx: GraphQLContext,
  ) => {
    await requireFolder(ctx.prisma, args.id);
    const name = validateFolderName(args.input.name);
    return ctx.prisma.folder.update({ where: { id: args.id }, data: { name } });
  },

  deleteFolder: async (_parent: unknown, args: { id: string }, ctx: GraphQLContext) => {
    await requireFolder(ctx.prisma, args.id);
    // Bookmarks in this folder are NOT deleted — the FK is ON DELETE SET NULL
    // (see prisma/schema.prisma), so they become unfiled instead of lost.
    await ctx.prisma.folder.delete({ where: { id: args.id } });
    return true;
  },
};

export const folderFieldResolvers = {
  bookmarkCount: async (parent: Folder, _args: unknown, ctx: GraphQLContext) => {
    return ctx.prisma.bookmark.count({ where: { folderId: parent.id } });
  },

  bookmarks: async (
    parent: Folder,
    args: Omit<PaginateBookmarksArgs, "folderId">,
    ctx: GraphQLContext,
  ) => {
    return paginateBookmarks(ctx.prisma, { ...args, folderId: parent.id });
  },
};
