import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth-helpers";
import { generateQuestionExplanation } from "@/lib/gemini";
import type { CorrectAnswerValue } from "@/lib/marking";

export async function POST(
  request: Request,
  context: { params: Promise<{ questionId: string }> }
) {
  const { user, response } = await requireUser();
  if (!user) return response!;

  const { questionId } = await context.params;
  const body = await request.json().catch(() => ({}));
  const attemptId = typeof body?.attemptId === "string" ? body.attemptId : undefined;

  try {
    const question = await prisma.question.findUnique({
      where: { id: questionId },
      include: {
        subject: { select: { name: true } },
        topic: { select: { name: true } },
      },
    });

    if (!question) {
      return NextResponse.json({ error: "Question not found" }, { status: 404 });
    }

    // Security check: only reveal/generate solutions if user is admin OR has checked/submitted this question
    if (user.role !== "ADMIN") {
      const eligibleAnswer = await prisma.attemptAnswer.findFirst({
        where: {
          questionId: question.id,
          ...(attemptId ? { attemptId } : {}),
          attempt: { userId: user.id },
          OR: [
            { isChecked: true },
            { attempt: { status: { in: ["SUBMITTED", "AUTO_SUBMITTED"] } } },
          ],
        },
        select: { id: true },
      });

      if (!eligibleAnswer) {
        return NextResponse.json(
          { error: "Check your answer first before viewing the solution." },
          { status: 403 }
        );
      }
    }

    // Serve cached explanation instantly if already stored in MongoDB
    if (question.explanationHtml && question.explanationHtml.trim().length > 0) {
      return NextResponse.json({
        explanationHtml: question.explanationHtml,
        cached: true,
      });
    }

    if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY.trim() === "") {
      return NextResponse.json(
        { error: "Solution generator is not configured (GEMINI_API_KEY missing)." },
        { status: 503 }
      );
    }

    const explanationHtml = await generateQuestionExplanation({
      subjectName: question.subject.name,
      topicName: question.topic.name,
      source: question.source,
      marks: question.marks,
      type: question.type,
      bodyHtml: question.bodyHtml,
      options: question.options,
      correctAnswer: question.correctAnswer as CorrectAnswerValue,
    });

    await prisma.question.update({
      where: { id: question.id },
      data: { explanationHtml },
    });

    return NextResponse.json({
      explanationHtml,
      cached: false,
    });
  } catch (err) {
    console.error("Failed to generate explanation:", err);
    return NextResponse.json(
      { error: "Could not generate explanation right now. Please try again." },
      { status: 500 }
    );
  }
}
