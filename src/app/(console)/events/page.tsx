import { redirect } from "next/navigation";
import { InspectorClient } from "@/components/InspectorClient";
import { getSession } from "@/lib/auth";
import { getWorkspaceDashboardData } from "@/lib/console-data";

export const dynamic = "force-dynamic";

export default async function EventsPage({
  searchParams,
}: {
  searchParams: Promise<{ selected?: string; endpoint?: string; status?: string }>;
}) {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }

  const [{ events, endpoints }, resolvedParams] = await Promise.all([
    getWorkspaceDashboardData(session.workspace.id),
    searchParams,
  ]);

  return (
    <InspectorClient
      initialEvents={events}
      endpoints={endpoints}
      initialSelectedId={resolvedParams.selected}
      initialEndpointFilter={resolvedParams.endpoint}
      initialStatusFilter={resolvedParams.status}
    />
  );
}
