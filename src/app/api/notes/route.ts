import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth-helpers";

const noteSchema = z.object({
  questionId: z.string().min(1),
  content: z.string().max(4000),
});

export async function POST(request: Request) {
  const { user, response } = await requireUser();
  if (!user) return response!;

  try {
    const body = await request.json();
    const parsed = noteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid note payload" }, { status: 400 });
    }

    const trimmed = parsed.data.content.trim();
    if (trimmed === "") {
      await prisma.note.deleteMany({
        where: { userId: user.id, questionId: parsed.data.questionId },
      });
      return NextResponse.json({ content: "" });
    }

    const note = await prisma.note.upsert({
      where: {
        userId_questionId: {
          userId: user.id,
          questionId: parsed.data.questionId,
        },
      },
      update: { content: trimmed },
      create: {
        userId: user.id,
        questionId: parsed.data.questionId,
        content: trimmed,
      },
    });

    return NextResponse.json({ content: note.content });
  } catch (err) {
    console.error("Note save failed:", err);
    return NextResponse.json({ error: "Failed to save note" }, { status: 500 });
  }
}
