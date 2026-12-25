export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { initDatabase } = await import("./lib/db-init");
    try {
      await initDatabase();
    } catch (err) {
      console.error("FlowRelay: database initialization warning:", err);
    }
    const { startInProcessWorker } = await import("./lib/worker-loop");
    startInProcessWorker();
  }
}
