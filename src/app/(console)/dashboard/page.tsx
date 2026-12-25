import { redirect } from "next/navigation";
import { DashboardClient } from "@/components/DashboardClient";
import { getSession } from "@/lib/auth";
import { getWorkspaceDashboardData } from "@/lib/console-data";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }

  const { stats, events, endpoints } = await getWorkspaceDashboardData(
    session.workspace.id
  );

  return (
    <DashboardClient
      initialStats={stats}
      initialEvents={events}
      initialEndpoints={endpoints}
    />
  );
}
