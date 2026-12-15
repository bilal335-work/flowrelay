import { NextResponse } from "next/server";
import { ingestWebhook } from "@/lib/delivery-engine";
import { startInProcessWorker, triggerWorkerTick } from "@/lib/worker-loop";

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const rawBody = await request.text();

  const headers: Record<string, string> = {};
  request.headers.forEach((value, key) => {
    headers[key] = value;
  });

  const forwardedFor = request.headers.get("x-forwarded-for");
  const sourceIp = forwardedFor ? forwardedFor.split(",")[0]?.trim() : "127.0.0.1";

  const result = await ingestWebhook({
    slug,
    rawBody,
    headers,
    sourceIp,
  });

  if (result.queuedDeliveries && result.queuedDeliveries > 0) {
    startInProcessWorker();
    triggerWorkerTick();
  }

  return NextResponse.json(
    {
      eventId: result.eventId ?? null,
      deduplicated: result.deduplicated,
      rejected: result.rejected,
      signatureStatus: result.signatureStatus ?? null,
      queuedDeliveries: result.queuedDeliveries ?? 0,
      message: result.message,
    },
    { status: result.httpStatus }
  );
}
