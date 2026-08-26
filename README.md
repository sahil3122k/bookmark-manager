# Bookmark Manager — GraphQL API

A small backend API for organizing bookmarks into folders, built with **Bun**, **TypeScript**,
**GraphQL Yoga**, **PostgreSQL**, and **Prisma**.

## Stack

| Concern         | Choice                                   |
|-----------------|-------------------------------------------|
| Runtime          | Bun                                       |
| Language         | TypeScript (strict mode)                  |
| GraphQL server   | GraphQL Yoga                              |
| Database         | PostgreSQL 16                             |
| ORM / migrations | Prisma                                    |
| Local infra      | Docker Compose (dev + test databases)     |
| Tests            | `bun:test` (unit + integration)           |

## Quick start

```bash
cp .env.example .env

# Starts postgres (dev) and postgres-test (integration tests) containers
docker compose up -d

bun install
bun run prisma:migrate      # applies the schema, creates the initial migration on first run
bun run seed                # optional: seeds a couple of folders/bookmarks
bun run dev                 # http://localhost:4000/graphql
```

Open `http://localhost:4000/graphql` for the GraphiQL playground.

## Running tests

```bash
bun run test:unit          # pure functions, no DB required
bun run test:integration   # spins queries against the real postgres-test DB
bun test                   # everything
```

Integration tests call `prisma migrate deploy` against `TEST_DATABASE_URL` automatically the
first time they run in a process (see `tests/integration/helpers.ts`), so you only need the
`postgres-test` container up — no manual migration step required for tests.

## Domain model

```
Folder
  id          String  @id
  name        String
  createdAt   DateTime
  updatedAt   DateTime

Bookmark
  id          String  @id
  title       String
  url         String
  tags        String[]
  folderId    String?   // nullable — a bookmark can be unfiled
  createdAt   DateTime
  updatedAt   DateTime
```

See `prisma/schema.prisma` for the full schema, including indexes.

**Deleting a folder does not delete its bookmarks.** The foreign key uses `onDelete: SetNull`,
so bookmarks inside a deleted folder become unfiled (`folderId: null`) rather than being lost.
This felt like the safer default for a "manager" app — silently cascading deletes on a folder
you might have organized bookmarks into for months seemed like the wrong failure mode. If bulk
delete-with-contents is ever needed, it can be added as an explicit
`deleteFolder(id: ID!, deleteBookmarks: Boolean)` argument later.

## API overview

Full schema in `src/graphql/typeDefs.ts`. Highlights:

- `createFolder` / `updateFolder` / `deleteFolder`
- `createBookmark` / `updateBookmark` / `deleteBookmark`
- `moveBookmark(id, folderId)` — pass `folderId: null` to unfile a bookmark
- `bookmarks(first, after, search, folderId)` — cursor-paginated, optional title search
  (case-insensitive substring match) and optional folder scoping
- `folder(id) { bookmarks(first, after, search) }` — nested, paginated bookmarks scoped to
  that folder, reusing the same pagination/search logic as the top-level query

### Example: create a folder and a bookmark in it

```graphql
mutation {
  createFolder(input: { name: "Reading List" }) { id }
}

mutation {
  createBookmark(input: {
    title: "Prisma Docs"
    url: "https://www.prisma.io/docs"
    tags: ["orm", "docs"]
    folderId: "<folder id from above>"
  }) {
    id
    title
    tags
    folder { name }
  }
}
```

### Example: paginate and search

```graphql
query {
  bookmarks(first: 10, search: "docs") {
    totalCount
    pageInfo { hasNextPage endCursor }
    edges { node { id title url } }
  }
}
```

Pass the previous page's `endCursor` as `after` to get the next page.

## Design decisions & trade-offs

- **Pagination.** Cursor-based, Relay-style (`edges` / `pageInfo` / `totalCount`), ordered by
  `(createdAt desc, id desc)`. The cursor is just a base64-wrapped bookmark `id` — Prisma's
  native `cursor`/`skip: 1` pagination looks that row up and continues from there in the same
  `orderBy`, so we don't need to encode the sort key itself into the cursor. `totalCount` costs
  an extra `COUNT(*)` per page; for an "Easy" bookmark manager this felt like a reasonable
  trade-off for a much nicer client experience (e.g. rendering "3 of 128") versus the complexity
  of making it optional/lazy.
- **Search.** Simple case-insensitive `contains` match on `title` via Postgres `ILIKE` (Prisma's
  `mode: "insensitive"`). No full-text search / ranking — out of scope for the stated
  requirements, and `pg_trgm` / `tsvector` would be over-engineering for this size of app.
- **Validation.** Hand-rolled validators in `src/lib/validation.ts` rather than pulling in Zod or
  a similar schema library. For ~4 input shapes this keeps the dependency list small and the
  error messages easy to tailor; it also collects *all* field errors before throwing (via a small
  internal `Validator` accumulator) instead of failing on the first one, so a client fixing a form
  sees every problem in one round trip.
- **Errors.** All expected failure modes throw an `AppError` subclass (`ValidationError`,
  `NotFoundError`) with a stable `extensions.code` (`BAD_USER_INPUT`, `NOT_FOUND`). Yoga's
  `maskedErrors` config lets those pass through untouched but converts anything unexpected
  (a raw Prisma/db error, a bug) into a generic `INTERNAL_SERVER_ERROR` so internals never leak
  to clients, while still logging the real error server-side.
- **Not-found vs. null.** Direct lookups by id (`Query.folder`, `Query.bookmark`) return `null`
  for a missing record — that's normal GraphQL, not an error. Mutations that *act on* an id that
  doesn't exist (`updateFolder`, `deleteBookmark`, `moveBookmark`, `createBookmark` with a bad
  `folderId`, ...) throw `NotFoundError`, since silently no-op'ing there would be confusing.
- **No auth.** The brief doesn't mention users/accounts, and the domain model in the spec has no
  owner field, so this is intentionally single-tenant. Adding a `User` model and scoping folders/
  bookmarks to it would be a small, additive change (see "If I had more time" below) rather than
  a redesign, since every resolver already goes through a single `context.prisma`.
- **Tags.** Stored as a native Postgres `text[]` column via Prisma rather than a separate `Tag`
  table + join table. Simpler for the stated requirements (no tag-level queries like "list all
  tags" or "rename a tag everywhere" were asked for); trimmed, de-duplicated (case-insensitively)
  and length-capped on write.
- **Project structure.** `src/graphql` (schema/context/server wiring) is kept separate from
  `src/resolvers` (business logic) and `src/lib` (pure helpers: validation, pagination, errors,
  cursor encoding). The pure helpers are unit-tested without touching a database; resolvers are
  covered by integration tests that hit a real Postgres instance, since the interesting bugs in a
  CRUD API (constraint violations, cascade behavior, actual query correctness) don't show up
  against a mock.

## If I had more time

- Rate limiting / query complexity limits (Yoga supports this) before exposing this publicly.
- A `User` model + auth, with folders/bookmarks scoped per-user.
- Bulk operations (`moveBookmarks(ids, folderId)`), since "move bookmarks between folders" in
  practice is often a multi-select action in a UI.
- Optimistic concurrency (`updatedAt` check) on updates.
- Full-text search over `title` + `url` if search needs to grow beyond a title substring match.

## Project layout

```
prisma/
  schema.prisma        # Folder + Bookmark models
  seed.ts               # optional dev seed data
src/
  graphql/
    typeDefs.ts          # SDL
    schema.ts            # createSchema(typeDefs, resolvers)
    context.ts            # per-request context (just { prisma } here)
    scalars.ts            # DateTime scalar
    yoga.ts                # Yoga instance + error masking
  resolvers/
    folder.ts, bookmark.ts, index.ts
  lib/
    prisma.ts             # PrismaClient singleton
    validation.ts          # input validation
    cursor.ts               # pagination cursor encode/decode
    bookmarkQueries.ts       # shared cursor-pagination query (search/filter)
    errors.ts                 # AppError / ValidationError / NotFoundError
  index.ts                     # Bun.serve entrypoint
tests/
  unit/                # validation + cursor, no DB
  integration/          # real Postgres, one test DB per docker-compose
docker-compose.yml
```

## Walkthrough

This README's "Design decisions & trade-offs" and "If I had more time" sections above double as
the written walkthrough — they cover what was built and why. (A short screen recording can be
linked here instead if preferred for submission.)
