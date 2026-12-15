import { redirect } from "next/navigation";
import { ConsoleShell } from "@/components/ConsoleShell";
import { TestSenderClient } from "@/components/TestSenderClient";
import { getSession } from "@/lib/auth";
import { getWorkspaceDashboardData } from "@/lib/console-data";
import { isLocalDestinationsAllowed } from "@/lib/ssrf";

export const dynamic = "force-dynamic";

export default async function TestSenderPage() {
  const session = await getSession();
  if (!session) {
    redirect("/");
  }

  const { stats, endpoints } = await getWorkspaceDashboardData(session.workspace.id);

  return (
    <ConsoleShell
      workspaceName={session.workspace.name}
      isDemo={session.workspace.isDemo}
      userEmail={session.user.email}
      role={session.role}
      deadLetterCount={stats.deadLetterCount}
      allowLocalDestinations={isLocalDestinationsAllowed()}
    >
      <TestSenderClient endpoints={endpoints} />
    </ConsoleShell>
  );
}
