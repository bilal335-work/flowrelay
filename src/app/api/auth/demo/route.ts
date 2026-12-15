import { NextResponse } from "next/server";
import { setSessionCookie } from "@/lib/auth";
import { ensureDemoWorkspaceSeeded } from "@/lib/demo-seed";
import { ensureSqlitePragmas } from "@/lib/prisma";

export async function POST() {
  await ensureSqlitePragmas();
  const { workspace, user } = await ensureDemoWorkspaceSeeded();

  await setSessionCookie({
    userId: user.id,
    workspaceId: workspace.id,
    role: "OWNER",
  });

  return NextResponse.json({
    user: { id: user.id, email: user.email, name: user.name },
    workspace: {
      id: workspace.id,
      name: workspace.name,
      slug: workspace.slug,
      isDemo: workspace.isDemo,
    },
    role: "OWNER",
  });
}
