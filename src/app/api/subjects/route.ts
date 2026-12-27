import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    const [subjects, approvedQuestions] = await Promise.all([
      prisma.subject.findMany({
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        include: {
          topics: {
            orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
          },
        },
      }),
      prisma.question.findMany({
        where: { status: "APPROVED" },
        select: {
          id: true,
          subjectId: true,
          topicId: true,
          marks: true,
          type: true,
        },
      }),
    ]);

    const subjectStats = new Map<
      string,
      { count: number; totalMarks: number; oneMark: number; twoMark: number; nat: number }
    >();
    const topicStats = new Map<
      string,
      { count: number; totalMarks: number; oneMark: number; twoMark: number; nat: number }
    >();

    for (const q of approvedQuestions) {
      const sEntry = subjectStats.get(q.subjectId) ?? {
        count: 0,
        totalMarks: 0,
        oneMark: 0,
        twoMark: 0,
        nat: 0,
      };
      sEntry.count += 1;
      sEntry.totalMarks += q.marks;
      if (q.marks === 1) sEntry.oneMark += 1;
      if (q.marks === 2) sEntry.twoMark += 1;
      if (q.type === "NAT") sEntry.nat += 1;
      subjectStats.set(q.subjectId, sEntry);

      const tEntry = topicStats.get(q.topicId) ?? {
        count: 0,
        totalMarks: 0,
        oneMark: 0,
        twoMark: 0,
        nat: 0,
      };
      tEntry.count += 1;
      tEntry.totalMarks += q.marks;
      if (q.marks === 1) tEntry.oneMark += 1;
      if (q.marks === 2) tEntry.twoMark += 1;
      if (q.type === "NAT") tEntry.nat += 1;
      topicStats.set(q.topicId, tEntry);
    }

    const payload = subjects.map((subject) => ({
      id: subject.id,
      name: subject.name,
      slug: subject.slug,
      description: subject.description,
      stats: subjectStats.get(subject.id) ?? {
        count: 0,
        totalMarks: 0,
        oneMark: 0,
        twoMark: 0,
        nat: 0,
      },
      topics: subject.topics.map((topic) => ({
        id: topic.id,
        name: topic.name,
        slug: topic.slug,
        stats: topicStats.get(topic.id) ?? {
          count: 0,
          totalMarks: 0,
          oneMark: 0,
          twoMark: 0,
          nat: 0,
        },
      })),
    }));

    return NextResponse.json({
      subjects: payload,
      totalApproved: approvedQuestions.length,
    });
  } catch (err) {
    console.error("Failed to fetch subjects:", err);
    return NextResponse.json({ error: "Failed to load subjects" }, { status: 500 });
  }
}
