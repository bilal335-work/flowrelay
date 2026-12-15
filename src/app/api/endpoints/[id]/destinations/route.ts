import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { ensureSqlitePragmas, prisma } from "@/lib/prisma";
import { FieldMapping, FilterRule } from "@/lib/rules";
import { validateDestinationUrl } from "@/lib/ssrf";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  await ensureSqlitePragmas();
  const { session, errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  const endpoint = await prisma.endpoint.findFirst({
    where: { id, workspaceId: session.workspace.id },
  });

  if (!endpoint) {
    return jsonError("Endpoint not found.", 404);
  }

  let body: {
    name?: string;
    url?: string;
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

  const name = body.name?.trim() || "";
  const url = body.url?.trim() || "";

  if (name.length < 2) {
    return jsonError("Destination name must be at least 2 characters.", 400);
  }

  const validation = await validateDestinationUrl(url);
  if (!validation.ok) {
    return jsonError(validation.reason, 400);
  }

  const maxAttempts = Math.min(Math.max(Number(body.maxAttempts ?? 4), 1), 8);
  const timeoutMs = Math.min(Math.max(Number(body.timeoutMs ?? 5000), 500), 15000);
  const mapMode = body.mapMode === "MAPPED_ONLY" ? "MAPPED_ONLY" : "MERGE";

  const isSimulated = validation.url.pathname.startsWith("/api/demo/receivers/");

  const destination = await prisma.destination.create({
    data: {
      endpointId: endpoint.id,
      name,
      url: validation.url.toString(),
      active: true,
      isSimulated,
      customHeadersJson: JSON.stringify(body.customHeaders ?? {}),
      filterRulesJson: JSON.stringify(body.filterRules ?? []),
      fieldMapJson: JSON.stringify(body.fieldMappings ?? []),
      mapMode,
      maxAttempts,
      timeoutMs,
    },
  });

  return NextResponse.json({ destination }, { status: 201 });
}
