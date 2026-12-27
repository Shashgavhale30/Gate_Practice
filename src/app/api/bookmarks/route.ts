import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth-helpers";

const bookmarkSchema = z.object({
  questionId: z.string().min(1),
});

export async function POST(request: Request) {
  const { user, response } = await requireUser();
  if (!user) return response!;

  try {
    const body = await request.json();
    const parsed = bookmarkSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid questionId" }, { status: 400 });
    }

    const existing = await prisma.bookmark.findUnique({
      where: {
        userId_questionId: {
          userId: user.id,
          questionId: parsed.data.questionId,
        },
      },
    });

    if (existing) {
      await prisma.bookmark.delete({ where: { id: existing.id } });
      return NextResponse.json({ bookmarked: false });
    }

    await prisma.bookmark.create({
      data: { userId: user.id, questionId: parsed.data.questionId },
    });
    return NextResponse.json({ bookmarked: true });
  } catch (err) {
    console.error("Bookmark toggle failed:", err);
    return NextResponse.json({ error: "Failed to update bookmark" }, { status: 500 });
  }
}
