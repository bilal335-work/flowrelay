import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { hashPassword, setSessionCookie } from "@/lib/auth";
import { jsonError, slugifyName } from "@/lib/api-helpers";
import { ensureSqlitePragmas, prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  await ensureSqlitePragmas();

  let body: {
    name?: string;
    email?: string;
    password?: string;
    workspaceName?: string;
  };
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON request body.", 400);
  }

  const name = body.name?.trim() || "";
  const email = body.email?.trim().toLowerCase() || "";
  const password = body.password || "";
  const workspaceName = body.workspaceName?.trim() || "";

  if (name.length < 2) {
    return jsonError("Please enter your name (at least 2 characters).", 400);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return jsonError("Please enter a valid email address.", 400);
  }
  if (password.length < 8) {
    return jsonError("Password must be at least 8 characters.", 400);
  }
  if (workspaceName.length < 2) {
    return jsonError("Please enter a workspace name (at least 2 characters).", 400);
  }

  const existingUser = await prisma.user.findUnique({ where: { email } });
  if (existingUser) {
    return jsonError("An account with that email already exists.", 409);
  }

  const baseSlug = slugifyName(workspaceName) || "workspace";
  const slugCandidate = `${baseSlug}-${crypto.randomBytes(3).toString("hex")}`;

  const created = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name,
        email,
        passwordHash: hashPassword(password),
      },
    });

    const workspace = await tx.workspace.create({
      data: {
        name: workspaceName,
        slug: slugCandidate,
        isDemo: false,
      },
    });

    await tx.workspaceMember.create({
      data: {
        workspaceId: workspace.id,
        userId: user.id,
        role: "OWNER",
      },
    });

    return { user, workspace };
  });

  await setSessionCookie({
    userId: created.user.id,
    workspaceId: created.workspace.id,
    role: "OWNER",
  });

  return NextResponse.json(
    {
      user: {
        id: created.user.id,
        email: created.user.email,
        name: created.user.name,
      },
      workspace: {
        id: created.workspace.id,
        name: created.workspace.name,
        slug: created.workspace.slug,
        isDemo: false,
      },
      role: "OWNER",
    },
    { status: 201 }
  );
}
