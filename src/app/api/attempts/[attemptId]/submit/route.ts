import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth-helpers";
import {
  evaluateAnswer,
  roundMarks,
  type CorrectAnswerValue,
  type UserAnswerValue,
} from "@/lib/marking";

const submitSchema = z.object({
  autoSubmitted: z.boolean().optional(),
  timeUsedSeconds: z.number().int().min(0).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  const { user, response } = await requireUser();
  if (!user) return response!;

  const { attemptId } = await context.params;

  try {
    const body = await request.json().catch(() => ({}));
    const parsed = submitSchema.safeParse(body);
    const autoSubmitted = parsed.success ? Boolean(parsed.data.autoSubmitted) : false;

    const attempt = await prisma.attempt.findFirst({
      where: { id: attemptId, userId: user.id },
      include: {
        answers: {
          include: { question: true },
        },
      },
    });

    if (!attempt) {
      return NextResponse.json({ error: "Attempt not found" }, { status: 404 });
    }

    if (attempt.status !== "IN_PROGRESS") {
      return NextResponse.json({
        attemptId: attempt.id,
        status: attempt.status,
        score: attempt.score,
      });
    }

    let rawScore = 0;
    let totalMarks = 0;
    let correctCount = 0;
    let wrongCount = 0;
    let unansweredCount = 0;

    for (const ans of attempt.answers) {
      totalMarks += ans.question.marks;
      const evalRes = evaluateAnswer(
        {
          type: ans.question.type,
          marks: ans.question.marks,
          correctAnswer: ans.question.correctAnswer as CorrectAnswerValue,
        },
        ans.answer as UserAnswerValue
      );

      rawScore += evalRes.marksAwarded;
      if (!evalRes.attempted) {
        unansweredCount += 1;
      } else if (evalRes.isCorrect === true) {
        correctCount += 1;
      } else if (evalRes.isCorrect === false) {
        wrongCount += 1;
      }

      await prisma.attemptAnswer.update({
        where: { id: ans.id },
        data: {
          isChecked: true,
          isCorrect: evalRes.isCorrect,
          marksAwarded: evalRes.marksAwarded,
        },
      });
    }

    const gradedAttempted = correctCount + wrongCount;
    const accuracy =
      gradedAttempted > 0
        ? Math.round(((correctCount / gradedAttempted) * 100 + Number.EPSILON) * 10) / 10
        : 0;
    const finalScore = roundMarks(rawScore);
    const rawElapsed = Math.max(
      attempt.timeUsedSeconds,
      parsed.success && parsed.data.timeUsedSeconds !== undefined
        ? parsed.data.timeUsedSeconds
        : Math.floor((Date.now() - attempt.startedAt.getTime()) / 1000)
    );
    const derivedElapsed =
      attempt.mode === "EXAM"
        ? Math.min(attempt.timeLimitSeconds, rawElapsed)
        : rawElapsed;

    const updated = await prisma.attempt.update({
      where: { id: attempt.id },
      data: {
        status: autoSubmitted ? "AUTO_SUBMITTED" : "SUBMITTED",
        finishedAt: new Date(),
        score: finalScore,
        totalMarks,
        timeUsedSeconds: derivedElapsed,
        correctCount,
        wrongCount,
        unansweredCount,
        accuracy,
      },
    });

    return NextResponse.json({
      attemptId: updated.id,
      status: updated.status,
      score: updated.score,
      totalMarks: updated.totalMarks,
      correctCount: updated.correctCount,
      wrongCount: updated.wrongCount,
      unansweredCount: updated.unansweredCount,
      accuracy: updated.accuracy,
    });
  } catch (err) {
    console.error("Failed to submit attempt:", err);
    return NextResponse.json({ error: "Failed to submit attempt" }, { status: 500 });
  }
}
