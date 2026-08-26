import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  await prisma.bookmark.deleteMany();
  await prisma.folder.deleteMany();

  const reading = await prisma.folder.create({ data: { name: "Reading List" } });
  const dev = await prisma.folder.create({ data: { name: "Dev Tools" } });

  await prisma.bookmark.createMany({
    data: [
      {
        title: "GraphQL Yoga Docs",
        url: "https://the-guild.dev/graphql/yoga-server",
        tags: ["graphql", "docs"],
        folderId: dev.id,
      },
      {
        title: "Prisma Docs",
        url: "https://www.prisma.io/docs",
        tags: ["orm", "docs"],
        folderId: dev.id,
      },
      {
        title: "A Philosophy of Software Design",
        url: "https://example.com/a-philosophy-of-software-design",
        tags: ["books"],
        folderId: reading.id,
      },
      {
        title: "Unfiled bookmark",
        url: "https://example.com/unfiled",
        tags: [],
        folderId: null,
      },
    ],
  });

  console.log("Seeded database.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
