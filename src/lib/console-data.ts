import { prisma } from "./prisma";
import { DashboardStats, EndpointRecord, EventRecord } from "./types";
import { DeadLetterItem } from "@/components/DeadLettersClient";

export async function getWorkspaceDashboardData(workspaceId: string): Promise<{
  stats: DashboardStats;
  events: EventRecord[];
  endpoints: EndpointRecord[];
}> {
  const [eventsRaw, endpointsRaw, statusGroups, deadLetterCount] = await Promise.all([
    prisma.webhookEvent.findMany({
      where: { endpoint: { workspaceId } },
      orderBy: { receivedAt: "desc" },
      take: 15,
      include: {
        endpoint: { select: { id: true, name: true, slug: true } },
        deliveries: {
          orderBy: { createdAt: "asc" },
          include: {
            destination: {
              select: { id: true, name: true, url: true, isSimulated: true },
            },
            attempts: { orderBy: { attemptNumber: "asc" } },
          },
        },
      },
    }),
    prisma.endpoint.findMany({
      where: { workspaceId },
      orderBy: { createdAt: "asc" },
      include: {
        destinations: { orderBy: { createdAt: "asc" } },
        _count: { select: { events: true } },
      },
    }),
    prisma.webhookEvent.groupBy({
      by: ["status"],
      where: { endpoint: { workspaceId } },
      _count: { _all: true },
    }),
    prisma.delivery.count({
      where: {
        status: "DEAD_LETTER",
        event: { endpoint: { workspaceId } },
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

  return {
    stats: { received, delivered, failed, retrying, deadLetterCount },
    events: JSON.parse(JSON.stringify(eventsRaw)) as EventRecord[],
    endpoints: JSON.parse(JSON.stringify(endpointsRaw)) as EndpointRecord[],
  };
}

export async function getWorkspaceDeadLetters(workspaceId: string): Promise<{
  deadLetters: DeadLetterItem[];
  deadLetterCount: number;
}> {
  const items = await prisma.delivery.findMany({
    where: {
      status: "DEAD_LETTER",
      event: { endpoint: { workspaceId } },
    },
    orderBy: { updatedAt: "desc" },
    include: {
      destination: {
        select: { id: true, name: true, url: true, isSimulated: true },
      },
      event: {
        select: {
          id: true,
          rawBody: true,
          signatureStatus: true,
          receivedAt: true,
          endpoint: { select: { id: true, name: true, slug: true } },
        },
      },
      attempts: {
        orderBy: { attemptNumber: "desc" },
        take: 3,
      },
    },
  });

  return {
    deadLetters: JSON.parse(JSON.stringify(items)) as DeadLetterItem[],
    deadLetterCount: items.length,
  };
}

export async function getWorkspaceDeadLetterCount(workspaceId: string): Promise<number> {
  return prisma.delivery.count({
    where: {
      status: "DEAD_LETTER",
      event: { endpoint: { workspaceId } },
    },
  });
}
