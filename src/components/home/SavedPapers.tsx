"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { Clock, FileText, Play, Target } from "lucide-react";
import { formatMinutesLabel } from "@/lib/format";

export interface SavedPaperItem {
  id: string;
  title: string;
  questionCount: number;
  totalMarks: number;
  timeLimitSeconds: number;
  subjectName: string | null;
  topicName: string | null;
}

export function SavedPapers({ papers }: { papers: SavedPaperItem[] }) {
  const router = useRouter();
  const { data: session } = useSession();
  const [startingId, setStartingId] = useState<string | null>(null);

  if (papers.length === 0) return null;

  async function handleStart(paperId: string, mode: "PRACTICE" | "EXAM") {
    if (!session?.user) {
      router.push("/login?callbackUrl=/");
      return;
    }
    setStartingId(`${paperId}:${mode}`);
    try {
      const res = await fetch("/api/test-sets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filterType: "TOPIC",
          testSetId: paperId,
          mode,
        }),
      });
      const data = await res.json();
      if (res.ok && data.attemptId) {
        router.push(`/test/${data.attemptId}`);
      }
    } finally {
      setStartingId(null);
    }
  }

  return (
    <section className="mt-10 border-t border-line pt-8">
      <div className="mb-4">
        <h2 className="text-lg font-semibold tracking-tight text-ink">
          Saved Topic Papers
        </h2>
        <p className="text-xs text-ink-muted">
          Each imported chapter PDF grouped as a complete GATE-style paper. Practice mode is untimed with step-by-step solutions; Exam mode uses a real GATE timer.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {papers.map((paper) => (
          <div
            key={paper.id}
            className="flex flex-col rounded-xl border border-line bg-surface p-4 shadow-xs"
          >
            <div className="text-[11px] font-medium uppercase tracking-wide text-accent">
              {paper.subjectName || "GATE CSE"}
            </div>
            <h3 className="mt-1 text-sm font-semibold leading-snug text-ink">
              {paper.topicName || paper.title}
            </h3>

            <dl className="mt-3 space-y-1 text-xs text-ink-muted">
              <div className="flex items-center justify-between">
                <dt className="flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5" /> Questions
                </dt>
                <dd className="font-mono font-semibold text-ink">{paper.questionCount}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="flex items-center gap-1.5">
                  <Target className="h-3.5 w-3.5" /> Marks
                </dt>
                <dd className="font-mono font-semibold text-ink">{paper.totalMarks}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" /> Time
                </dt>
                <dd className="font-mono font-semibold text-ink">
                  {formatMinutesLabel(paper.timeLimitSeconds)}
                </dd>
              </div>
            </dl>

            <div className="mt-4 grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                disabled={startingId !== null}
                onClick={() => handleStart(paper.id, "PRACTICE")}
                className="inline-flex items-center justify-center gap-1 rounded-lg bg-accent px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-accent-hover disabled:opacity-50"
              >
                <Play className="h-3 w-3" />
                {startingId === `${paper.id}:PRACTICE` ? "..." : "Practice"}
              </button>
              <button
                type="button"
                disabled={startingId !== null}
                onClick={() => handleStart(paper.id, "EXAM")}
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-semibold text-ink transition hover:bg-surface-muted disabled:opacity-50"
              >
                {startingId === `${paper.id}:EXAM` ? "..." : "Exam"}
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
