import Link from "next/link";
import { prisma } from "@/lib/db";
import { TestBuilder, type SubjectOption } from "@/components/home/TestBuilder";
import { SavedPapers, type SavedPaperItem } from "@/components/home/SavedPapers";
import { ArrowRight, FileUp, ShieldCheck } from "lucide-react";

export const dynamic = "force-dynamic";

async function loadSavedPapers(): Promise<SavedPaperItem[]> {
  try {
    const sets = await prisma.testSet.findMany({
      where: { title: { contains: "PYQ Paper" } },
      orderBy: { title: "asc" },
      include: {
        subject: { select: { name: true } },
        topic: { select: { name: true } },
      },
    });
    return sets.map((s) => ({
      id: s.id,
      title: s.title,
      questionCount: s.questionIds.length,
      totalMarks: s.totalMarks,
      timeLimitSeconds: s.timeLimitSeconds,
      subjectName: s.subject?.name ?? null,
      topicName: s.topic?.name ?? null,
    }));
  } catch (err) {
    console.error("Failed to load saved papers:", err);
    return [];
  }
}

async function loadSubjects(): Promise<SubjectOption[]> {
  try {
    const [subjects, approved] = await Promise.all([
      prisma.subject.findMany({
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        include: {
          topics: { orderBy: [{ sortOrder: "asc" }, { name: "asc" }] },
        },
      }),
      prisma.question.findMany({
        where: { status: "APPROVED" },
        select: { subjectId: true, topicId: true, marks: true, type: true },
      }),
    ]);

    const sMap = new Map<string, SubjectOption["stats"]>();
    const tMap = new Map<string, SubjectOption["stats"]>();

    for (const q of approved) {
      const s = sMap.get(q.subjectId) ?? { count: 0, totalMarks: 0, oneMark: 0, twoMark: 0, nat: 0 };
      s.count += 1;
      s.totalMarks += q.marks;
      if (q.marks === 1) s.oneMark += 1;
      if (q.marks === 2) s.twoMark += 1;
      if (q.type === "NAT") s.nat += 1;
      sMap.set(q.subjectId, s);

      const t = tMap.get(q.topicId) ?? { count: 0, totalMarks: 0, oneMark: 0, twoMark: 0, nat: 0 };
      t.count += 1;
      t.totalMarks += q.marks;
      if (q.marks === 1) t.oneMark += 1;
      if (q.marks === 2) t.twoMark += 1;
      if (q.type === "NAT") t.nat += 1;
      tMap.set(q.topicId, t);
    }

    return subjects.map((subject) => ({
      id: subject.id,
      name: subject.name,
      slug: subject.slug,
      description: subject.description,
      stats: sMap.get(subject.id) ?? { count: 0, totalMarks: 0, oneMark: 0, twoMark: 0, nat: 0 },
      topics: subject.topics.map((topic) => ({
        id: topic.id,
        name: topic.name,
        slug: topic.slug,
        stats: tMap.get(topic.id) ?? { count: 0, totalMarks: 0, oneMark: 0, twoMark: 0, nat: 0 },
      })),
    }));
  } catch (err) {
    console.error("Home DB read failed:", err);
    return [];
  }
}

export default async function HomePage() {
  const [subjects, savedPapers] = await Promise.all([loadSubjects(), loadSavedPapers()]);
  const totalQuestions = subjects.reduce((acc, s) => acc + s.stats.count, 0);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="mb-8 flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs font-medium uppercase tracking-wider text-accent">
            GATE Computer Science & IT
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-ink">
            Timed Subject-by-Subject Practice
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-ink-muted">
            Configure a test set with exact GATE CSE marking (<span className="font-mono">+1/+2</span>,{" "}
            <span className="font-mono">-1/3</span> &amp; <span className="font-mono">-2/3</span> on MCQ,
            zero negative on MSQ/NAT) and <span className="font-mono">1.8 min/mark</span> timing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/imports"
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 py-2 text-xs font-medium text-ink transition hover:bg-surface-muted"
          >
            <FileUp className="h-3.5 w-3.5" />
            Import PDF / URL
          </Link>
          <Link
            href="/progress"
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 py-2 text-xs font-medium text-ink transition hover:bg-surface-muted"
          >
            View Progress
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {totalQuestions === 0 ? (
        <div className="rounded-xl border border-line bg-surface p-8 text-center">
          <ShieldCheck className="mx-auto h-10 w-10 text-ink-muted" />
          <h2 className="mt-3 text-lg font-semibold text-ink">No approved questions yet</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-ink-muted">
            Run <code className="rounded bg-surface-muted px-1.5 py-0.5 font-mono">npm run db:seed</code> to
            load the 20 sample GATE CSE questions, or import a PDF from the Import screen.
          </p>
        </div>
      ) : (
        <>
          <TestBuilder subjects={subjects} />
          <SavedPapers papers={savedPapers} />
        </>
      )}
    </div>
  );
}
