import { auth } from "@/auth";
import { NextResponse } from "next/server";

export async function requireUser() {
  const session = await auth();
  if (!session?.user?.id) {
    return {
      user: null,
      response: NextResponse.json({ error: "Authentication required" }, { status: 401 }),
    };
  }
  return { user: session.user, response: null };
}

export function canAccessImports(role: "USER" | "ADMIN"): boolean {
  if (role === "ADMIN") return true;
  return process.env.ALLOW_USER_IMPORTS !== "false";
}

export async function requireImportAccess() {
  const { user, response } = await requireUser();
  if (!user) return { user: null, response };

  if (!canAccessImports(user.role)) {
    return {
      user: null,
      response: NextResponse.json(
        { error: "Admin role required to import or review questions." },
        { status: 403 }
      ),
    };
  }
  return { user, response: null };
}
