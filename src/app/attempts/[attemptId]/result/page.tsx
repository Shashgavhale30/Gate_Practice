import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { ResultReview, type ReviewItem } from "@/components/result/ResultReview";
import type { CorrectAnswerValue, UserAnswerValue } from "@/lib/marking";

export const dynamic = "force-dynamic";

export default async function ResultPage({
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

  if (!attempt) notFound();
  if (attempt.status === "IN_PROGRESS") {
    redirect(`/test/${attempt.id}`);
  }

  const qIds = attempt.answers.map((a) => a.questionId);
  const [bookmarks, notes] = await Promise.all([
    prisma.bookmark.findMany({
      where: { userId: session.user.id, questionId: { in: qIds } },
      select: { questionId: true },
    }),
    prisma.note.findMany({
      where: { userId: session.user.id, questionId: { in: qIds } },
      select: { questionId: true, content: true },
    }),
  ]);

  const bSet = new Set(bookmarks.map((b) => b.questionId));
  const nMap = new Map(notes.map((n) => [n.questionId, n.content]));

  const items: ReviewItem[] = attempt.answers.map((a) => ({
    id: a.id,
    questionId: a.questionId,
    questionOrder: a.questionOrder,
    answer: a.answer as UserAnswerValue,
    isCorrect: a.isCorrect,
    marksAwarded: a.marksAwarded,
    timeSpentSeconds: a.timeSpentSeconds,
    markedForReview: a.markedForReview,
    bookmarked: bSet.has(a.questionId),
    note: nMap.get(a.questionId) ?? "",
    question: {
      source: a.question.source,
      marks: a.question.marks,
      type: a.question.type,
      bodyHtml: a.question.bodyHtml,
      options: a.question.options,
      correctAnswer: a.question.correctAnswer as CorrectAnswerValue,
      explanationHtml: a.question.explanationHtml,
      subjectName: a.question.subject.name,
      topicName: a.question.topic.name,
    },
  }));

  return (
    <ResultReview
      summary={{
        id: attempt.id,
        testSetId: attempt.testSetId,
        title: attempt.testSet.title,
        mode: attempt.mode,
        status: attempt.status,
        score: attempt.score,
        totalMarks: attempt.totalMarks,
        timeUsedSeconds: attempt.timeUsedSeconds,
        timeLimitSeconds: attempt.timeLimitSeconds,
        correctCount: attempt.correctCount,
        wrongCount: attempt.wrongCount,
        unansweredCount: attempt.unansweredCount,
        accuracy: attempt.accuracy,
      }}
      initialItems={items}
    />
  );
}
