import { NextResponse } from "next/server";
import { ActiveSession, getSession } from "./auth";

export function jsonError(message: string, status: number = 400) {
  return NextResponse.json({ error: message }, { status });
}

export async function requireApiSession(): Promise<
  | { session: ActiveSession; errorResponse: null }
  | { session: null; errorResponse: NextResponse }
> {
  const session = await getSession();
  if (!session) {
    return {
      session: null,
      errorResponse: jsonError("You need to sign in to access this resource.", 401),
    };
  }
  return { session, errorResponse: null };
}

export function slugifyName(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}
