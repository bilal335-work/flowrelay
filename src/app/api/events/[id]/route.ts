import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { ensureSqlitePragmas, prisma } from "@/lib/prisma";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  await ensureSqlitePragmas();
  const { session, errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  const event = await prisma.webhookEvent.findFirst({
    where: {
      id,
      endpoint: { workspaceId: session.workspace.id },
    },
    include: {
      endpoint: {
        select: { id: true, name: true, slug: true, requireSignature: true },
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
  });

  if (!event) {
    return jsonError("Webhook event not found.", 404);
  }

  return NextResponse.json({ event });
}
