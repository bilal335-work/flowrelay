import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { jsonError, requireApiSession, slugifyName } from "@/lib/api-helpers";
import { generateSigningSecret } from "@/lib/hmac";
import { ensureSqlitePragmas, prisma } from "@/lib/prisma";

export async function GET() {
  await ensureSqlitePragmas();
  const { session, errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  const endpoints = await prisma.endpoint.findMany({
    where: { workspaceId: session.workspace.id },
    orderBy: { createdAt: "asc" },
    include: {
      destinations: {
        orderBy: { createdAt: "asc" },
      },
      _count: {
        select: { events: true },
      },
    },
  });

  return NextResponse.json({ endpoints });
}

export async function POST(request: Request) {
  await ensureSqlitePragmas();
  const { session, errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  let body: {
    name?: string;
    slug?: string;
    description?: string;
    requireSignature?: boolean;
  };
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON request body.", 400);
  }

  const name = body.name?.trim() || "";
  if (name.length < 2) {
    return jsonError("Endpoint name must be at least 2 characters.", 400);
  }

  const requestedSlug = slugifyName(body.slug?.trim() || name);
  if (!requestedSlug) {
    return jsonError("Please enter a valid endpoint name or slug.", 400);
  }

  const existing = await prisma.endpoint.findUnique({ where: { slug: requestedSlug } });
  const finalSlug = existing
    ? `${requestedSlug}-${crypto.randomBytes(2).toString("hex")}`
    : requestedSlug;

  const endpoint = await prisma.endpoint.create({
    data: {
      workspaceId: session.workspace.id,
      name,
      slug: finalSlug,
      description: body.description?.trim() || null,
      signingSecret: generateSigningSecret(),
      requireSignature: Boolean(body.requireSignature),
      active: true,
    },
    include: {
      destinations: true,
      _count: { select: { events: true } },
    },
  });

  return NextResponse.json({ endpoint }, { status: 201 });
}
