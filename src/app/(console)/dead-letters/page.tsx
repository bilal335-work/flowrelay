import { redirect } from "next/navigation";
import { DeadLettersClient } from "@/components/DeadLettersClient";
import { getSession } from "@/lib/auth";
import { getWorkspaceDeadLetters } from "@/lib/console-data";

export const dynamic = "force-dynamic";

export default async function DeadLettersPage() {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }

  const { deadLetters } = await getWorkspaceDeadLetters(session.workspace.id);

  return <DeadLettersClient initialItems={deadLetters} />;
}
