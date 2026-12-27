import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { TestRunner, type RunnerQuestionItem } from "@/components/test/TestRunner";
import type { CorrectAnswerValue, UserAnswerValue } from "@/lib/marking";

export const dynamic = "force-dynamic";

export default async function TestPage({
  params,
}: {
  params: Promise<{ attemptId: string }>;
}) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login");
  }

  const { attemptId } = await params;

  const attempt = await prisma.attempt.findFirst({
    where: { id: attemptId, userId: session.user.id },
    include: {
      testSet: { select: { title: true } },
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
    notFound();
  }

  if (attempt.status !== "IN_PROGRESS") {
    redirect(`/attempts/${attempt.id}/result`);
  }

  const bookmarks = await prisma.bookmark.findMany({
    where: {
      userId: session.user.id,
      questionId: { in: attempt.answers.map((a) => a.questionId) },
    },
    select: { questionId: true },
  });
  const bookmarkSet = new Set(bookmarks.map((b) => b.questionId));

  const items: RunnerQuestionItem[] = attempt.answers.map((a) => {
    const reveal = attempt.mode === "PRACTICE" && a.isChecked;
    return {
      id: a.id,
      questionId: a.questionId,
      questionOrder: a.questionOrder,
      answer: a.answer as UserAnswerValue,
      paletteStatus: a.paletteStatus,
      isChecked: a.isChecked,
      isCorrect: reveal ? a.isCorrect : null,
      marksAwarded: reveal ? a.marksAwarded : 0,
      timeSpentSeconds: a.timeSpentSeconds,
      markedForReview: a.markedForReview,
      bookmarked: bookmarkSet.has(a.questionId),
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
        correctAnswer: reveal ? (a.question.correctAnswer as CorrectAnswerValue) : undefined,
        explanationHtml: reveal ? a.question.explanationHtml : undefined,
      },
    };
  });

  return (
    <TestRunner
      initialAttempt={{
        id: attempt.id,
        title: attempt.testSet.title,
        mode: attempt.mode,
        status: attempt.status,
        score: attempt.score,
        totalMarks: attempt.totalMarks,
        timeUsedSeconds: attempt.timeUsedSeconds,
        timeLimitSeconds: attempt.timeLimitSeconds,
      }}
      initialItems={items}
    />
  );
}
