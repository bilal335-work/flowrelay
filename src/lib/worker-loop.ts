import { processDueDeliveries } from "./delivery-engine";

const POLL_INTERVAL_MS = 1500;

const globalForWorker = globalThis as unknown as {
  __flowrelayWorkerStarted?: boolean;
  __flowrelayWorkerRunning?: boolean;
  __flowrelayWorkerTimer?: ReturnType<typeof setInterval>;
};

async function runTickSafe(): Promise<void> {
  if (globalForWorker.__flowrelayWorkerRunning) return;
  globalForWorker.__flowrelayWorkerRunning = true;
  try {
    // Drain up to 20 deliveries per tick without blocking the event loop indefinitely.
    await processDueDeliveries({ batchSize: 20 });
  } catch (err) {
    console.error("FlowRelay worker tick error:", err);
  } finally {
    globalForWorker.__flowrelayWorkerRunning = false;
  }
}

export function triggerWorkerTick(): void {
  setTimeout(() => {
    void runTickSafe();
  }, 25);
}

export function startInProcessWorker(): void {
  if (globalForWorker.__flowrelayWorkerStarted) return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  if (process.env.DISABLE_IN_PROCESS_WORKER === "true") return;

  globalForWorker.__flowrelayWorkerStarted = true;
  globalForWorker.__flowrelayWorkerTimer = setInterval(() => {
    void runTickSafe();
  }, POLL_INTERVAL_MS);

  // Do not keep a standalone script or test runner alive solely because of the poll timer.
  if (typeof globalForWorker.__flowrelayWorkerTimer.unref === "function") {
    globalForWorker.__flowrelayWorkerTimer.unref();
  }
}
