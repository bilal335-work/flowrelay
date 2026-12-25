import { notFound, redirect } from "next/navigation";
import { EndpointSettingsClient } from "@/components/EndpointSettingsClient";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { EndpointRecord } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function EndpointDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }

  const { id } = await params;
  const endpointRaw = await prisma.endpoint.findFirst({
    where: { id, workspaceId: session.workspace.id },
    include: {
      destinations: { orderBy: { createdAt: "asc" } },
      _count: { select: { events: true } },
    },
  });

  if (!endpointRaw) {
    notFound();
  }

  const endpoint = JSON.parse(JSON.stringify(endpointRaw)) as EndpointRecord;

  return <EndpointSettingsClient initialEndpoint={endpoint} />;
}
