import { redirect } from "next/navigation";
import { EndpointsClient } from "@/components/EndpointsClient";
import { getSession } from "@/lib/auth";
import { getWorkspaceDashboardData } from "@/lib/console-data";

export const dynamic = "force-dynamic";

export default async function EndpointsPage() {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }

  const { endpoints } = await getWorkspaceDashboardData(session.workspace.id);

  return <EndpointsClient initialEndpoints={endpoints} />;
}
