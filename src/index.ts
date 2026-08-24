import { buildYoga } from "./graphql/yoga.ts";

const yoga = buildYoga();
const port = Number(process.env.PORT ?? 4000);

Bun.serve({
  port,
  fetch: yoga.fetch,
});

console.log(`🔖 Bookmark Manager GraphQL API ready at http://localhost:${port}/graphql`);
