import { redirect } from "next/navigation";
import { ReactNode } from "react";
import { ConsoleShell } from "@/components/ConsoleShell";
import { getSession } from "@/lib/auth";
import { getWorkspaceDeadLetterCount } from "@/lib/console-data";
import { isLocalDestinationsAllowed } from "@/lib/ssrf";

export const dynamic = "force-dynamic";

export default async function ConsoleLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }

  const deadLetterCount = await getWorkspaceDeadLetterCount(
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
      {children}
    </ConsoleShell>
  );
}
