import { redirect } from "next/navigation";
import { ConsoleShell } from "@/components/ConsoleShell";
import { InspectorClient } from "@/components/InspectorClient";
import { getSession } from "@/lib/auth";
import { getWorkspaceDashboardData } from "@/lib/console-data";
import { isLocalDestinationsAllowed } from "@/lib/ssrf";

export const dynamic = "force-dynamic";

export default async function EventsPage({
  searchParams,
}: {
  searchParams: Promise<{ selected?: string; endpoint?: string; status?: string }>;
}) {
  const session = await getSession();
  if (!session) {
    redirect("/");
  }

  const [{ stats, events, endpoints }, resolvedParams] = await Promise.all([
    getWorkspaceDashboardData(session.workspace.id),
    searchParams,
  ]);

  return (
    <ConsoleShell
      workspaceName={session.workspace.name}
      isDemo={session.workspace.isDemo}
      userEmail={session.user.email}
      role={session.role}
      deadLetterCount={stats.deadLetterCount}
      allowLocalDestinations={isLocalDestinationsAllowed()}
    >
      <InspectorClient
        initialEvents={events}
        endpoints={endpoints}
        initialSelectedId={resolvedParams.selected}
        initialEndpointFilter={resolvedParams.endpoint}
        initialStatusFilter={resolvedParams.status}
      />
    </ConsoleShell>
  );
}
