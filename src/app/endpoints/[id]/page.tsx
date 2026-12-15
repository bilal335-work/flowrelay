import { notFound, redirect } from "next/navigation";
import { ConsoleShell } from "@/components/ConsoleShell";
import { EndpointSettingsClient } from "@/components/EndpointSettingsClient";
import { getSession } from "@/lib/auth";
import { getWorkspaceDeadLetterCount } from "@/lib/console-data";
import { prisma } from "@/lib/prisma";
import { isLocalDestinationsAllowed } from "@/lib/ssrf";
import { EndpointRecord } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function EndpointDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSession();
  if (!session) {
    redirect("/");
  }

  const { id } = await params;
  const [endpointRaw, deadLetterCount] = await Promise.all([
    prisma.endpoint.findFirst({
      where: { id, workspaceId: session.workspace.id },
      include: {
        destinations: { orderBy: { createdAt: "asc" } },
        _count: { select: { events: true } },
      },
    }),
    getWorkspaceDeadLetterCount(session.workspace.id),
  ]);

  if (!endpointRaw) {
    notFound();
  }

  const endpoint = JSON.parse(JSON.stringify(endpointRaw)) as EndpointRecord;

  return (
    <ConsoleShell
      workspaceName={session.workspace.name}
      isDemo={session.workspace.isDemo}
      userEmail={session.user.email}
      role={session.role}
      deadLetterCount={deadLetterCount}
      allowLocalDestinations={isLocalDestinationsAllowed()}
    >
      <EndpointSettingsClient initialEndpoint={endpoint} />
    </ConsoleShell>
  );
}
