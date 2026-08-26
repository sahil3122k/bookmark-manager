import { DateTimeScalar } from "../graphql/scalars.ts";
import { folderQueries, folderMutations, folderFieldResolvers } from "./folder.ts";
import { bookmarkQueries, bookmarkMutations, bookmarkFieldResolvers } from "./bookmark.ts";

export const resolvers = {
  DateTime: DateTimeScalar,

  Query: {
    ...folderQueries,
    ...bookmarkQueries,
  },

  Mutation: {
    ...folderMutations,
    ...bookmarkMutations,
  },

  Folder: folderFieldResolvers,
  Bookmark: bookmarkFieldResolvers,
};
