import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/api-helpers";
import { ensureSqlitePragmas, prisma } from "@/lib/prisma";

export async function GET() {
  await ensureSqlitePragmas();
  const { session, errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  const deadLetters = await prisma.delivery.findMany({
    where: {
      status: "DEAD_LETTER",
      event: {
        endpoint: { workspaceId: session.workspace.id },
      },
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

  return NextResponse.json({ deadLetters });
}
