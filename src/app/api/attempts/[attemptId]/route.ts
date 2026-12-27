import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth-helpers";

export async function GET(
  _request: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  const { user, response } = await requireUser();
  if (!user) return response!;

  const { attemptId } = await context.params;

  try {
    const attempt = await prisma.attempt.findFirst({
      where: { id: attemptId, userId: user.id },
      include: {
        testSet: { select: { id: true, title: true, filterType: true } },
        answers: {
          orderBy: { questionOrder: "asc" },
          include: {
            question: {
              include: {
                subject: { select: { name: true } },
                topic: { select: { name: true } },
              },
            },
          },
        },
      },
    });

    if (!attempt) {
      return NextResponse.json({ error: "Attempt not found" }, { status: 404 });
    }

    const questionIds = attempt.answers.map((a) => a.questionId);
    const [bookmarks, notes] = await Promise.all([
      prisma.bookmark.findMany({
        where: { userId: user.id, questionId: { in: questionIds } },
        select: { questionId: true },
      }),
      prisma.note.findMany({
        where: { userId: user.id, questionId: { in: questionIds } },
        select: { questionId: true, content: true },
      }),
    ]);

    const bookmarkSet = new Set(bookmarks.map((b) => b.questionId));
    const noteMap = new Map(notes.map((n) => [n.questionId, n.content]));
    const isFinished = attempt.status !== "IN_PROGRESS";

    const items = attempt.answers.map((a) => {
      const revealAnswer = isFinished || (attempt.mode === "PRACTICE" && a.isChecked);
      return {
        id: a.id,
        questionId: a.questionId,
        questionOrder: a.questionOrder,
        answer: a.answer,
        paletteStatus: a.paletteStatus,
        isChecked: a.isChecked,
        isCorrect: revealAnswer ? a.isCorrect : null,
        marksAwarded: revealAnswer ? a.marksAwarded : 0,
        timeSpentSeconds: a.timeSpentSeconds,
        markedForReview: a.markedForReview,
        bookmarked: bookmarkSet.has(a.questionId),
        note: noteMap.get(a.questionId) ?? "",
        question: {
          id: a.question.id,
          source: a.question.source,
          year: a.question.year,
          marks: a.question.marks,
          type: a.question.type,
          bodyHtml: a.question.bodyHtml,
          options: a.question.options,
          subjectName: a.question.subject.name,
          topicName: a.question.topic.name,
          correctAnswer: revealAnswer ? a.question.correctAnswer : undefined,
          explanationHtml: revealAnswer ? a.question.explanationHtml : undefined,
        },
      };
    });

    return NextResponse.json({
      attempt: {
        id: attempt.id,
        testSetId: attempt.testSetId,
        title: attempt.testSet.title,
        mode: attempt.mode,
        status: attempt.status,
        startedAt: attempt.startedAt,
        finishedAt: attempt.finishedAt,
        score: attempt.score,
        totalMarks: attempt.totalMarks,
        timeUsedSeconds: attempt.timeUsedSeconds,
        timeLimitSeconds: attempt.timeLimitSeconds,
        correctCount: attempt.correctCount,
        wrongCount: attempt.wrongCount,
        unansweredCount: attempt.unansweredCount,
        accuracy: attempt.accuracy,
      },
      items,
    });
  } catch (err) {
    console.error("Failed to fetch attempt:", err);
    return NextResponse.json({ error: "Failed to load attempt" }, { status: 500 });
  }
}
