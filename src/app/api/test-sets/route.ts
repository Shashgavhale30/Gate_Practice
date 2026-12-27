import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth-helpers";
import { computeTimeLimitSeconds } from "@/lib/marking";
import { buildTopicStats, pickWeakestTopics } from "@/lib/weak-topics";

const createTestSetSchema = z.object({
  title: z.string().trim().max(120).optional(),
  filterType: z.enum([
    "SUBJECT",
    "TOPIC",
    "RANDOM_N",
    "ONE_MARK",
    "TWO_MARK",
    "NAT_ONLY",
    "WEAK_TOPICS",
    "RETRY_WRONG",
    "CUSTOM",
  ]),
  subjectId: z.string().optional(),
  topicId: z.string().optional(),
  count: z.number().int().min(1).max(100).optional(),
  questionIds: z.array(z.string()).optional(),
  sourceAttemptId: z.string().optional(),
  testSetId: z.string().optional(),
  mode: z.enum(["PRACTICE", "EXAM"]).default("PRACTICE"),
});

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export async function POST(request: Request) {
  const { user, response } = await requireUser();
  if (!user) return response!;

  try {
    const body = await request.json();
    const parsed = createTestSetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid test configuration" },
        { status: 400 }
      );
    }

    const input = parsed.data;
    let testSetId = input.testSetId;
    let selectedQuestions: Array<{ id: string; marks: number }> = [];
    let resolvedTitle = input.title || "GATE Practice Test";

    if (testSetId) {
      // Retake an existing TestSet
      const existingSet = await prisma.testSet.findUnique({ where: { id: testSetId } });
      if (!existingSet) {
        return NextResponse.json({ error: "Test set not found" }, { status: 404 });
      }
      const qs = await prisma.question.findMany({
        where: { id: { in: existingSet.questionIds } },
        select: { id: true, marks: true },
      });
      const qMap = new Map(qs.map((q) => [q.id, q]));
      selectedQuestions = existingSet.questionIds
        .map((id) => qMap.get(id))
        .filter((q): q is { id: string; marks: number } => Boolean(q));
      resolvedTitle = existingSet.title;
    } else if (input.filterType === "RETRY_WRONG" && input.sourceAttemptId) {
      const attempt = await prisma.attempt.findFirst({
        where: { id: input.sourceAttemptId, userId: user.id },
        include: {
          answers: {
            where: { isCorrect: false },
            include: { question: { select: { id: true, marks: true } } },
          },
          testSet: { select: { title: true } },
        },
      });
      if (!attempt) {
        return NextResponse.json({ error: "Attempt not found" }, { status: 404 });
      }
      selectedQuestions = attempt.answers.map((a) => a.question);
      resolvedTitle = `Retry Wrong — ${attempt.testSet.title}`;
    } else if (input.filterType === "WEAK_TOPICS") {
      const userAnswers = await prisma.attemptAnswer.findMany({
        where: {
          attempt: { userId: user.id, status: { in: ["SUBMITTED", "AUTO_SUBMITTED"] } },
        },
        include: {
          question: {
            select: {
              topicId: true,
              topic: { select: { name: true } },
              subject: { select: { name: true } },
            },
          },
        },
      });

      const byTopic = new Map<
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

      for (const ans of userAnswers) {
        const entry = byTopic.get(ans.question.topicId) ?? {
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
          entry.attempted += 1;
          entry.correct += 1;
        } else if (ans.isCorrect === false) {
          entry.attempted += 1;
          entry.wrong += 1;
        } else {
          entry.skipped += 1;
        }
        entry.totalTimeSeconds += ans.timeSpentSeconds;
        byTopic.set(ans.question.topicId, entry);
      }

      const weakest = pickWeakestTopics(buildTopicStats(Array.from(byTopic.values())), 3);
      if (weakest.length === 0) {
        return NextResponse.json(
          { error: "Complete at least one test first so we can identify your weak topics." },
          { status: 400 }
        );
      }

      const topicIds = weakest.map((t) => t.topicId);
      const pool = await prisma.question.findMany({
        where: { status: "APPROVED", topicId: { in: topicIds } },
        select: { id: true, marks: true },
      });
      selectedQuestions = shuffle(pool).slice(0, input.count ?? 15);
      resolvedTitle = `Weak Topics: ${weakest.map((t) => t.topicName).join(", ")}`;
    } else if (input.filterType === "CUSTOM" && input.questionIds?.length) {
      selectedQuestions = await prisma.question.findMany({
        where: { id: { in: input.questionIds }, status: "APPROVED" },
        select: { id: true, marks: true },
      });
      resolvedTitle = input.title || "Custom Practice Set";
    } else {
      const where: Record<string, unknown> = { status: "APPROVED" };
      if (input.subjectId && input.subjectId !== "all") {
        where.subjectId = input.subjectId;
      }
      if (input.topicId && input.topicId !== "all") {
        where.topicId = input.topicId;
      }
      if (input.filterType === "ONE_MARK") where.marks = 1;
      if (input.filterType === "TWO_MARK") where.marks = 2;
      if (input.filterType === "NAT_ONLY") where.type = "NAT";

      const pool = await prisma.question.findMany({
        where,
        select: { id: true, marks: true },
        orderBy: { createdAt: "asc" },
      });

      selectedQuestions =
        input.filterType === "RANDOM_N"
          ? shuffle(pool).slice(0, input.count ?? 10)
          : input.count
          ? pool.slice(0, input.count)
          : pool;

      if (!input.title) {
        const labelMap: Record<string, string> = {
          SUBJECT: "Subject Test",
          TOPIC: "Topic Test",
          RANDOM_N: `Random ${selectedQuestions.length} Qs`,
          ONE_MARK: "1-Mark Drill",
          TWO_MARK: "2-Mark Drill",
          NAT_ONLY: "NAT-Only Drill",
        };
        resolvedTitle = labelMap[input.filterType] ?? "GATE Practice Test";
      }
    }

    if (selectedQuestions.length === 0) {
      return NextResponse.json(
        { error: "No approved questions match the selected filters." },
        { status: 400 }
      );
    }

    const totalMarks = selectedQuestions.reduce((acc, q) => acc + q.marks, 0);
    const timeLimitSeconds = computeTimeLimitSeconds(totalMarks);

    if (!testSetId) {
      const createdSet = await prisma.testSet.create({
        data: {
          userId: user.id,
          title: resolvedTitle,
          filterType: input.filterType,
          subjectId: input.subjectId && input.subjectId !== "all" ? input.subjectId : null,
          topicId: input.topicId && input.topicId !== "all" ? input.topicId : null,
          questionIds: selectedQuestions.map((q) => q.id),
          totalMarks,
          timeLimitSeconds,
        },
      });
      testSetId = createdSet.id;
    }

    const attempt = await prisma.attempt.create({
      data: {
        userId: user.id,
        testSetId,
        mode: input.mode,
        status: "IN_PROGRESS",
        totalMarks,
        timeLimitSeconds,
        unansweredCount: selectedQuestions.length,
        answers: {
          create: selectedQuestions.map((q, idx) => ({
            questionId: q.id,
            questionOrder: idx,
            paletteStatus: idx === 0 ? "NOT_ANSWERED" : "NOT_VISITED",
          })),
        },
      },
      select: { id: true },
    });

    return NextResponse.json({ attemptId: attempt.id, testSetId }, { status: 201 });
  } catch (err) {
    console.error("Failed to create test set:", err);
    return NextResponse.json({ error: "Failed to start test" }, { status: 500 });
  }
}
