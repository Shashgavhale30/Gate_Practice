import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth-helpers";
import {
  evaluateAnswer,
  hasUserAnswer,
  roundMarks,
  type CorrectAnswerValue,
  type UserAnswerValue,
} from "@/lib/marking";

const saveAnswerSchema = z.object({
  questionId: z.string().min(1),
  answer: z
    .union([z.number(), z.array(z.number().int().min(0)), z.string(), z.null()])
    .optional(),
  markedForReview: z.boolean().optional(),
  paletteStatus: z
    .enum([
      "NOT_VISITED",
      "NOT_ANSWERED",
      "ANSWERED",
      "MARKED_FOR_REVIEW",
      "ANSWERED_AND_MARKED",
    ])
    .optional(),
  checkNow: z.boolean().optional(),
  timeSpentSeconds: z.number().int().min(0).optional(),
  elapsedTotalSeconds: z.number().int().min(0).optional(),
  mode: z.enum(["PRACTICE", "EXAM"]).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  const { user, response } = await requireUser();
  if (!user) return response!;

  const { attemptId } = await context.params;

  try {
    const body = await request.json();
    const parsed = saveAnswerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid answer payload" }, { status: 400 });
    }

    const attempt = await prisma.attempt.findFirst({
      where: { id: attemptId, userId: user.id },
    });
    if (!attempt) {
      return NextResponse.json({ error: "Attempt not found" }, { status: 404 });
    }
    if (attempt.status !== "IN_PROGRESS") {
      return NextResponse.json({ error: "Attempt is already submitted" }, { status: 409 });
    }

    // Allow toggling Practice/Exam mode on the fly if desired
    const activeMode = parsed.data.mode ?? attempt.mode;
    if (parsed.data.mode && parsed.data.mode !== attempt.mode) {
      await prisma.attempt.update({
        where: { id: attempt.id },
        data: { mode: parsed.data.mode },
      });
    }

    const record = await prisma.attemptAnswer.findUnique({
      where: {
        attemptId_questionId: {
          attemptId: attempt.id,
          questionId: parsed.data.questionId,
        },
      },
      include: { question: true },
    });

    if (!record) {
      return NextResponse.json({ error: "Question not part of attempt" }, { status: 404 });
    }

    // Once locked/checked in Practice mode, block modifying the answer (still allow review flag / time)
    const nextAnswer =
      record.isChecked || parsed.data.answer === undefined
        ? (record.answer as UserAnswerValue)
        : (parsed.data.answer as UserAnswerValue);

    const nextMarked =
      parsed.data.markedForReview !== undefined
        ? parsed.data.markedForReview
        : record.markedForReview;

    const answered = hasUserAnswer(record.question.type, nextAnswer);
    let nextPalette = parsed.data.paletteStatus ?? record.paletteStatus;
    if (!parsed.data.paletteStatus) {
      if (answered && nextMarked) nextPalette = "ANSWERED_AND_MARKED";
      else if (answered) nextPalette = "ANSWERED";
      else if (nextMarked) nextPalette = "MARKED_FOR_REVIEW";
      else nextPalette = "NOT_ANSWERED";
    }

    const shouldCheck = activeMode === "PRACTICE" && Boolean(parsed.data.checkNow) && !record.isChecked;
    let isChecked = record.isChecked;
    let isCorrect = record.isCorrect;
    let marksAwarded = record.marksAwarded;

    if (shouldCheck) {
      const evalRes = evaluateAnswer(
        {
          type: record.question.type,
          marks: record.question.marks,
          correctAnswer: record.question.correctAnswer as CorrectAnswerValue,
        },
        nextAnswer
      );
      isChecked = true;
      isCorrect = evalRes.isCorrect;
      marksAwarded = evalRes.marksAwarded;
    }

    const updated = await prisma.attemptAnswer.update({
      where: { id: record.id },
      data: {
        answer: nextAnswer as object,
        markedForReview: nextMarked,
        paletteStatus: nextPalette,
        isChecked,
        isCorrect,
        marksAwarded,
        timeSpentSeconds:
          parsed.data.timeSpentSeconds !== undefined
            ? Math.max(record.timeSpentSeconds, parsed.data.timeSpentSeconds)
            : record.timeSpentSeconds,
      },
    });

    // Update running score & elapsed time in Practice mode
    const allChecked = await prisma.attemptAnswer.findMany({
      where: { attemptId: attempt.id, isChecked: true },
      select: { marksAwarded: true },
    });
    const runningScore = roundMarks(allChecked.reduce((sum, a) => sum + a.marksAwarded, 0));

    if (parsed.data.elapsedTotalSeconds !== undefined || shouldCheck) {
      await prisma.attempt.update({
        where: { id: attempt.id },
        data: {
          score: runningScore,
          timeUsedSeconds:
            parsed.data.elapsedTotalSeconds !== undefined
              ? Math.max(attempt.timeUsedSeconds, parsed.data.elapsedTotalSeconds)
              : attempt.timeUsedSeconds,
        },
      });
    }

    const reveal = activeMode === "PRACTICE" && updated.isChecked;
    return NextResponse.json({
      answer: updated.answer,
      paletteStatus: updated.paletteStatus,
      markedForReview: updated.markedForReview,
      isChecked: updated.isChecked,
      isCorrect: reveal ? updated.isCorrect : null,
      marksAwarded: reveal ? updated.marksAwarded : 0,
      runningScore,
      correctAnswer: reveal ? record.question.correctAnswer : undefined,
      explanationHtml: reveal ? record.question.explanationHtml : undefined,
    });
  } catch (err) {
    console.error("Failed to save answer:", err);
    return NextResponse.json({ error: "Failed to save answer" }, { status: 500 });
  }
}
