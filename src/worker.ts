import "dotenv/config";
import { processDueDeliveries } from "./lib/delivery-engine";
import { prisma } from "./lib/prisma";

const INTERVAL_MS = 1000;
let stopping = false;

async function loop() {
  console.log("FlowRelay standalone delivery worker started.");
  while (!stopping) {
    try {
      const count = await processDueDeliveries({ batchSize: 25 });
      if (count > 0) {
        console.log(`Processed ${count} delivery job(s).`);
      }
    } catch (err) {
      console.error("Worker tick failed:", err);
    }
    await new Promise((resolve) => setTimeout(resolve, INTERVAL_MS));
  }
}

process.on("SIGINT", async () => {
  stopping = true;
  await prisma.$disconnect();
  process.exit(0);
});

process.on("SIGTERM", async () => {
  stopping = true;
  await prisma.$disconnect();
  process.exit(0);
});

void loop();
