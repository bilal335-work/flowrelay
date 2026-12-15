import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { generateSigningSecret } from "@/lib/hmac";
import { ensureSqlitePragmas, prisma } from "@/lib/prisma";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  await ensureSqlitePragmas();
  const { session, errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  const endpoint = await prisma.endpoint.findFirst({
    where: { id, workspaceId: session.workspace.id },
    include: {
      destinations: { orderBy: { createdAt: "asc" } },
      _count: { select: { events: true } },
    },
  });

  if (!endpoint) {
    return jsonError("Endpoint not found.", 404);
  }

  return NextResponse.json({ endpoint });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  await ensureSqlitePragmas();
  const { session, errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  const existing = await prisma.endpoint.findFirst({
    where: { id, workspaceId: session.workspace.id },
  });

  if (!existing) {
    return jsonError("Endpoint not found.", 404);
  }

  let body: {
    name?: string;
    description?: string | null;
    active?: boolean;
    requireSignature?: boolean;
    rotateSecret?: boolean;
  };
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON request body.", 400);
  }

  if (body.name !== undefined && body.name.trim().length < 2) {
    return jsonError("Endpoint name must be at least 2 characters.", 400);
  }

  const updated = await prisma.endpoint.update({
    where: { id: existing.id },
    data: {
      name: body.name !== undefined ? body.name.trim() : existing.name,
      description:
        body.description !== undefined
          ? body.description?.trim() || null
          : existing.description,
      active: body.active !== undefined ? Boolean(body.active) : existing.active,
      requireSignature:
        body.requireSignature !== undefined
          ? Boolean(body.requireSignature)
          : existing.requireSignature,
      signingSecret: body.rotateSecret ? generateSigningSecret() : existing.signingSecret,
    },
    include: {
      destinations: { orderBy: { createdAt: "asc" } },
      _count: { select: { events: true } },
    },
  });

  return NextResponse.json({ endpoint: updated });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  await ensureSqlitePragmas();
  const { session, errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  const existing = await prisma.endpoint.findFirst({
    where: { id, workspaceId: session.workspace.id },
  });

  if (!existing) {
    return jsonError("Endpoint not found.", 404);
  }

  await prisma.endpoint.delete({ where: { id: existing.id } });
  return NextResponse.json({ ok: true });
}
