export const typeDefs = /* GraphQL */ `
  scalar DateTime

  type Folder {
    id: ID!
    name: String!
    createdAt: DateTime!
    updatedAt: DateTime!
    bookmarkCount: Int!
    "Nested, cursor-paginated bookmarks in this folder. Optionally filtered by title."
    bookmarks(first: Int, after: String, search: String): BookmarkConnection!
  }

  type Bookmark {
    id: ID!
    title: String!
    url: String!
    tags: [String!]!
    folder: Folder
    createdAt: DateTime!
    updatedAt: DateTime!
  }

  type PageInfo {
    hasNextPage: Boolean!
    endCursor: String
  }

  type BookmarkEdge {
    cursor: String!
    node: Bookmark!
  }

  type BookmarkConnection {
    edges: [BookmarkEdge!]!
    pageInfo: PageInfo!
    totalCount: Int!
  }

  input CreateFolderInput {
    name: String!
  }

  input UpdateFolderInput {
    name: String!
  }

  input CreateBookmarkInput {
    title: String!
    url: String!
    tags: [String!]
    folderId: ID
  }

  input UpdateBookmarkInput {
    title: String
    url: String
    tags: [String!]
  }

  type Query {
    folder(id: ID!): Folder
    folders: [Folder!]!

    bookmark(id: ID!): Bookmark

    "Top-level bookmark search/listing, cursor-paginated. Pass folderId to scope to one folder."
    bookmarks(
      first: Int
      after: String
      search: String
      folderId: ID
    ): BookmarkConnection!
  }

  type Mutation {
    createFolder(input: CreateFolderInput!): Folder!
    updateFolder(id: ID!, input: UpdateFolderInput!): Folder!
    "Deletes a folder. Bookmarks inside it are kept and become unfiled (folderId: null)."
    deleteFolder(id: ID!): Boolean!

    createBookmark(input: CreateBookmarkInput!): Bookmark!
    updateBookmark(id: ID!, input: UpdateBookmarkInput!): Bookmark!
    deleteBookmark(id: ID!): Boolean!

    "Moves a bookmark to another folder, or to id: null to unfile it."
    moveBookmark(id: ID!, folderId: ID): Bookmark!
  }
`;
