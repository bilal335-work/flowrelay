import { AuthPortal } from "@/components/AuthPortal";
import { ConsoleShell } from "@/components/ConsoleShell";
import { DashboardClient } from "@/components/DashboardClient";
import { getSession } from "@/lib/auth";
import { getWorkspaceDashboardData } from "@/lib/console-data";
import { isLocalDestinationsAllowed } from "@/lib/ssrf";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const session = await getSession();
  if (!session) {
    return <AuthPortal />;
  }

  const { stats, events, endpoints } = await getWorkspaceDashboardData(
    session.workspace.id
  );

  return (
    <ConsoleShell
      workspaceName={session.workspace.name}
      isDemo={session.workspace.isDemo}
      userEmail={session.user.email}
      role={session.role}
      deadLetterCount={stats.deadLetterCount}
      allowLocalDestinations={isLocalDestinationsAllowed()}
    >
      <DashboardClient
        initialStats={stats}
        initialEvents={events}
        initialEndpoints={endpoints}
      />
    </ConsoleShell>
  );
}
