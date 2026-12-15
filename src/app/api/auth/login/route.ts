import { NextResponse } from "next/server";
import { setSessionCookie, verifyPassword } from "@/lib/auth";
import { jsonError } from "@/lib/api-helpers";
import { ensureSqlitePragmas, prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  await ensureSqlitePragmas();

  let body: { email?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON request body.", 400);
  }

  const email = body.email?.trim().toLowerCase() || "";
  const password = body.password || "";

  if (!email || !password) {
    return jsonError("Email and password are required.", 400);
  }

  const user = await prisma.user.findUnique({
    where: { email },
    include: {
      memberships: {
        include: { workspace: true },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!user || !verifyPassword(password, user.passwordHash)) {
    return jsonError("Incorrect email or password.", 401);
  }

  const membership = user.memberships[0];
  if (!membership) {
    return jsonError("No workspace membership found for this account.", 403);
  }

  await setSessionCookie({
    userId: user.id,
    workspaceId: membership.workspaceId,
    role: membership.role,
  });

  return NextResponse.json({
    user: { id: user.id, email: user.email, name: user.name },
    workspace: {
      id: membership.workspace.id,
      name: membership.workspace.name,
      slug: membership.workspace.slug,
      isDemo: membership.workspace.isDemo,
    },
    role: membership.role,
  });
}
