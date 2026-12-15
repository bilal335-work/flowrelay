import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { ensureSqlitePragmas, prisma } from "@/lib/prisma";
import { FieldMapping, FilterRule } from "@/lib/rules";
import { validateDestinationUrl } from "@/lib/ssrf";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  await ensureSqlitePragmas();
  const { session, errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  const existing = await prisma.destination.findFirst({
    where: {
      id,
      endpoint: { workspaceId: session.workspace.id },
    },
  });

  if (!existing) {
    return jsonError("Destination not found.", 404);
  }

  let body: {
    name?: string;
    url?: string;
    active?: boolean;
    customHeaders?: Record<string, string>;
    filterRules?: FilterRule[];
    fieldMappings?: FieldMapping[];
    mapMode?: "MERGE" | "MAPPED_ONLY";
    maxAttempts?: number;
    timeoutMs?: number;
  };
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON request body.", 400);
  }

  let nextUrl = existing.url;
  let nextIsSimulated = existing.isSimulated;
  if (body.url !== undefined) {
    const validation = await validateDestinationUrl(body.url);
    if (!validation.ok) {
      return jsonError(validation.reason, 400);
    }
    nextUrl = validation.url.toString();
    nextIsSimulated = validation.url.pathname.startsWith("/api/demo/receivers/");
  }

  if (body.name !== undefined && body.name.trim().length < 2) {
    return jsonError("Destination name must be at least 2 characters.", 400);
  }

  const updated = await prisma.destination.update({
    where: { id: existing.id },
    data: {
      name: body.name !== undefined ? body.name.trim() : existing.name,
      url: nextUrl,
      isSimulated: nextIsSimulated,
      active: body.active !== undefined ? Boolean(body.active) : existing.active,
      customHeadersJson:
        body.customHeaders !== undefined
          ? JSON.stringify(body.customHeaders)
          : existing.customHeadersJson,
      filterRulesJson:
        body.filterRules !== undefined
          ? JSON.stringify(body.filterRules)
          : existing.filterRulesJson,
      fieldMapJson:
        body.fieldMappings !== undefined
          ? JSON.stringify(body.fieldMappings)
          : existing.fieldMapJson,
      mapMode:
        body.mapMode !== undefined
          ? body.mapMode === "MAPPED_ONLY"
            ? "MAPPED_ONLY"
            : "MERGE"
          : existing.mapMode,
      maxAttempts:
        body.maxAttempts !== undefined
          ? Math.min(Math.max(Number(body.maxAttempts), 1), 8)
          : existing.maxAttempts,
      timeoutMs:
        body.timeoutMs !== undefined
          ? Math.min(Math.max(Number(body.timeoutMs), 500), 15000)
          : existing.timeoutMs,
    },
  });

  return NextResponse.json({ destination: updated });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  await ensureSqlitePragmas();
  const { session, errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  const existing = await prisma.destination.findFirst({
    where: {
      id,
      endpoint: { workspaceId: session.workspace.id },
    },
  });

  if (!existing) {
    return jsonError("Destination not found.", 404);
  }

  await prisma.destination.delete({ where: { id: existing.id } });
  return NextResponse.json({ ok: true });
}
