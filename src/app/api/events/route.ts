import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/api-helpers";
import { ensureSqlitePragmas, prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  await ensureSqlitePragmas();
  const { session, errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  const url = new URL(request.url);
  const endpointId = url.searchParams.get("endpointId")?.trim() || "";
  const status = url.searchParams.get("status")?.trim() || "";
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit") || 50), 1), 100);

  const workspaceWhere = {
    endpoint: { workspaceId: session.workspace.id },
  };

  const where = {
    ...workspaceWhere,
    ...(endpointId ? { endpointId } : {}),
    ...(status ? { status } : {}),
  };

  const [events, statusGroups, deadLetterCount] = await Promise.all([
    prisma.webhookEvent.findMany({
      where,
      orderBy: { receivedAt: "desc" },
      take: limit,
      include: {
        endpoint: {
          select: { id: true, name: true, slug: true },
        },
        deliveries: {
          orderBy: { createdAt: "asc" },
          include: {
            destination: {
              select: { id: true, name: true, url: true, isSimulated: true },
            },
            attempts: {
              orderBy: { attemptNumber: "asc" },
            },
          },
        },
      },
    }),
    prisma.webhookEvent.groupBy({
      by: ["status"],
      where: workspaceWhere,
      _count: { _all: true },
    }),
    prisma.delivery.count({
      where: {
        status: "DEAD_LETTER",
        event: { endpoint: { workspaceId: session.workspace.id } },
      },
    }),
  ]);

  let received = 0;
  let delivered = 0;
  let failed = 0;
  let retrying = 0;

  for (const row of statusGroups) {
    const count = row._count._all;
    received += count;
    if (row.status === "DELIVERED") delivered += count;
    if (row.status === "FAILED" || row.status === "PARTIAL" || row.status === "REJECTED") {
      failed += count;
    }
    if (row.status === "RETRYING" || row.status === "QUEUED") {
      retrying += count;
    }
  }

  return NextResponse.json({
    events,
    stats: {
      received,
      delivered,
      failed,
      retrying,
      deadLetterCount,
    },
  });
}
