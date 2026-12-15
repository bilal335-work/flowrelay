import "dotenv/config";
import { ensureDemoWorkspaceSeeded } from "../src/lib/demo-seed";
import { prisma } from "../src/lib/prisma";

async function main() {
  const { workspace, user } = await ensureDemoWorkspaceSeeded();
  console.log(`Seeded fictional demo workspace "${workspace.name}" (${workspace.slug}) for ${user.email}`);
}

main()
  .catch((err) => {
    console.error("Failed to seed database:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
