import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { replayDelivery } from "@/lib/delivery-engine";
import { startInProcessWorker, triggerWorkerTick } from "@/lib/worker-loop";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  const result = await replayDelivery(id, session.workspace.id);

  if (!result.ok) {
    return jsonError(result.message, 404);
  }

  startInProcessWorker();
  triggerWorkerTick();

  return NextResponse.json(result);
}
