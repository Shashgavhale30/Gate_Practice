import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireImportAccess } from "@/lib/auth-helpers";

export async function GET(
  _request: Request,
  context: { params: Promise<{ importId: string }> }
) {
  const { user, response } = await requireImportAccess();
  if (!user) return response!;

  const { importId } = await context.params;

  const [importRecord, questions, subjects] = await Promise.all([
    prisma.import.findUnique({ where: { id: importId } }),
    prisma.question.findMany({
      where: { createdFromId: importId },
      orderBy: [{ originalPage: "asc" }, { createdAt: "asc" }],
      include: {
        subject: { select: { id: true, name: true } },
        topic: { select: { id: true, name: true } },
      },
    }),
    prisma.subject.findMany({
      orderBy: { name: "asc" },
      include: { topics: { orderBy: { name: "asc" } } },
    }),
  ]);

  if (!importRecord) {
    return NextResponse.json({ error: "Import not found" }, { status: 404 });
  }

  return NextResponse.json({ importRecord, questions, subjects });
}
