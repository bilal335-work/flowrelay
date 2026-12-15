import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { signWebhookPayload } from "@/lib/hmac";
import { ensureSqlitePragmas, prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  await ensureSqlitePragmas();
  const { session, errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  let body: {
    endpointId?: string;
    payload?: string;
    signatureMode?: "valid" | "invalid" | "unsigned";
    idempotencyKey?: string;
  };
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON request body.", 400);
  }

  const endpoint = await prisma.endpoint.findFirst({
    where: {
      id: body.endpointId,
      workspaceId: session.workspace.id,
    },
  });

  if (!endpoint) {
    return jsonError("Endpoint not found in your workspace.", 404);
  }

  const rawPayload = body.payload ?? "{}";
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-FlowRelay-Test-Sender": "local-simulation",
  };

  if (body.idempotencyKey?.trim()) {
    headers["Idempotency-Key"] = body.idempotencyKey.trim();
  }

  const sigMode = body.signatureMode ?? "valid";
  if (sigMode === "valid") {
    headers["X-FlowRelay-Signature"] = signWebhookPayload(endpoint.signingSecret, rawPayload);
  } else if (sigMode === "invalid") {
    headers["X-FlowRelay-Signature"] =
      "t=1700000000,v1=0000000000000000000000000000000000000000000000000000000000000000";
  }

  const originUrl = new URL(request.url);
  if (originUrl.hostname === "0.0.0.0") {
    originUrl.hostname = "127.0.0.1";
  }
  const ingestUrl = `${originUrl.origin}/api/ingest/${endpoint.slug}`;

  const response = await fetch(ingestUrl, {
    method: "POST",
    headers,
    body: rawPayload,
  });

  const result = await response.json().catch(() => ({}));
  return NextResponse.json(
    {
      httpStatus: response.status,
      ingestUrl,
      ...result,
    },
    { status: 200 }
  );
}
