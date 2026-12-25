import { redirect } from "next/navigation";
import { TestSenderClient } from "@/components/TestSenderClient";
import { getSession } from "@/lib/auth";
import { getWorkspaceDashboardData } from "@/lib/console-data";

export const dynamic = "force-dynamic";

export default async function TestSenderPage() {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }

  const { endpoints } = await getWorkspaceDashboardData(session.workspace.id);

  return <TestSenderClient endpoints={endpoints} />;
}
