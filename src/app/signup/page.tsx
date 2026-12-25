import { redirect } from "next/navigation";
import { AuthPortal } from "@/components/AuthPortal";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function SignupPage() {
  const session = await getSession();
  if (session) {
    redirect("/dashboard");
  }

  return <AuthPortal initialMode="signup" />;
}
