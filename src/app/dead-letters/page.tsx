import { redirect } from "next/navigation";
import { ConsoleShell } from "@/components/ConsoleShell";
import { DeadLettersClient } from "@/components/DeadLettersClient";
import { getSession } from "@/lib/auth";
import { getWorkspaceDeadLetters } from "@/lib/console-data";
import { isLocalDestinationsAllowed } from "@/lib/ssrf";

export const dynamic = "force-dynamic";

export default async function DeadLettersPage() {
  const session = await getSession();
  if (!session) {
    redirect("/");
  }

  const { deadLetters, deadLetterCount } = await getWorkspaceDeadLetters(
    session.workspace.id
  );

  return (
    <ConsoleShell
      workspaceName={session.workspace.name}
      isDemo={session.workspace.isDemo}
      userEmail={session.user.email}
      role={session.role}
      deadLetterCount={deadLetterCount}
      allowLocalDestinations={isLocalDestinationsAllowed()}
    >
      <DeadLettersClient initialItems={deadLetters} />
    </ConsoleShell>
  );
}
