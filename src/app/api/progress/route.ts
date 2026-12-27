import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth-helpers";
import { buildTopicStats, pickWeakestTopics } from "@/lib/weak-topics";

export async function GET() {
  const { user, response } = await requireUser();
  if (!user) return response!;

  try {
    const [attempts, bookmarks, notes] = await Promise.all([
      prisma.attempt.findMany({
        where: {
          userId: user.id,
          status: { in: ["SUBMITTED", "AUTO_SUBMITTED"] },
        },
        orderBy: { finishedAt: "asc" },
        include: {
          testSet: { select: { title: true } },
          answers: {
            include: {
              question: {
                select: {
                  id: true,
                  source: true,
                  type: true,
                  marks: true,
                  bodyHtml: true,
                  topicId: true,
                  topic: { select: { name: true } },
                  subject: { select: { name: true } },
                },
              },
            },
          },
        },
      }),
      prisma.bookmark.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: "desc" },
        include: {
          question: {
            select: {
              id: true,
              source: true,
              type: true,
              marks: true,
              bodyHtml: true,
              topic: { select: { name: true } },
              subject: { select: { name: true } },
            },
          },
        },
      }),
      prisma.note.findMany({
        where: { userId: user.id },
        select: { questionId: true, content: true },
      }),
    ]);

    const noteMap = new Map(notes.map((n) => [n.questionId, n.content]));

    const trend = attempts.map((a) => ({
      attemptId: a.id,
      title: a.testSet.title,
      date: a.finishedAt ?? a.startedAt,
      score: a.score,
      totalMarks: a.totalMarks,
      percentage: a.totalMarks > 0 ? Math.round((a.score / a.totalMarks) * 1000) / 10 : 0,
      accuracy: a.accuracy,
      timeUsedSeconds: a.timeUsedSeconds,
    }));

    const topicMap = new Map<
      string,
      {
        topicId: string;
        topicName: string;
        subjectName: string;
        attempted: number;
        correct: number;
        wrong: number;
        skipped: number;
        totalTimeSeconds: number;
      }
    >();

    const skippedMap = new Map<
      string,
      {
        questionId: string;
        source: string;
        subjectName: string;
        topicName: string;
        type: string;
        marks: number;
        bodyHtml: string;
        skipCount: number;
      }
    >();

    let totalCorrect = 0;
    let totalWrong = 0;
    let totalSkipped = 0;

    for (const attempt of attempts) {
      for (const ans of attempt.answers) {
        const t = topicMap.get(ans.question.topicId) ?? {
          topicId: ans.question.topicId,
          topicName: ans.question.topic.name,
          subjectName: ans.question.subject.name,
          attempted: 0,
          correct: 0,
          wrong: 0,
          skipped: 0,
          totalTimeSeconds: 0,
        };

        if (ans.isCorrect === true) {
          t.attempted += 1;
          t.correct += 1;
          totalCorrect += 1;
        } else if (ans.isCorrect === false) {
          t.attempted += 1;
          t.wrong += 1;
          totalWrong += 1;
        } else {
          t.skipped += 1;
          totalSkipped += 1;
          const sk = skippedMap.get(ans.questionId) ?? {
            questionId: ans.questionId,
            source: ans.question.source,
            subjectName: ans.question.subject.name,
            topicName: ans.question.topic.name,
            type: ans.question.type,
            marks: ans.question.marks,
            bodyHtml: ans.question.bodyHtml,
            skipCount: 0,
          };
          sk.skipCount += 1;
          skippedMap.set(ans.questionId, sk);
        }

        t.totalTimeSeconds += ans.timeSpentSeconds;
        topicMap.set(ans.question.topicId, t);
      }
    }

    const topicStats = buildTopicStats(Array.from(topicMap.values())).sort(
      (a, b) => a.accuracy - b.accuracy
    );
    const weakTopics = pickWeakestTopics(topicStats, 3);
    const mostSkipped = Array.from(skippedMap.values())
      .sort((a, b) => b.skipCount - a.skipCount)
      .slice(0, 10);

    const overallGraded = totalCorrect + totalWrong;
    const overallAccuracy =
      overallGraded > 0 ? Math.round((totalCorrect / overallGraded) * 1000) / 10 : 0;

    return NextResponse.json({
      overview: {
        totalAttempts: attempts.length,
        totalCorrect,
        totalWrong,
        totalSkipped,
        overallAccuracy,
      },
      trend,
      topicStats,
      weakTopics,
      mostSkipped,
      bookmarks: bookmarks.map((b) => ({
        questionId: b.questionId,
        source: b.question.source,
        type: b.question.type,
        marks: b.question.marks,
        subjectName: b.question.subject.name,
        topicName: b.question.topic.name,
        bodyHtml: b.question.bodyHtml,
        note: noteMap.get(b.questionId) ?? "",
        createdAt: b.createdAt,
      })),
    });
  } catch (err) {
    console.error("Failed to fetch progress:", err);
    return NextResponse.json({ error: "Failed to load progress" }, { status: 500 });
  }
}
