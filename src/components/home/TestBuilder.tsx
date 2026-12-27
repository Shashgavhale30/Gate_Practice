"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  AlertCircle,
  Clock,
  FileText,
  Layers,
  Play,
  Target,
} from "lucide-react";
import { computeTimeLimitSeconds } from "@/lib/marking";
import { formatMinutesLabel } from "@/lib/format";

export interface SubjectOption {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  stats: {
    count: number;
    totalMarks: number;
    oneMark: number;
    twoMark: number;
    nat: number;
  };
  topics: Array<{
    id: string;
    name: string;
    slug: string;
    stats: {
      count: number;
      totalMarks: number;
      oneMark: number;
      twoMark: number;
      nat: number;
    };
  }>;
}

type FilterChoice = "ALL" | "RANDOM_N" | "ONE_MARK" | "TWO_MARK" | "NAT_ONLY";

const TEST_TYPES: Array<{ id: FilterChoice; label: string; desc: string }> = [
  { id: "ALL", label: "All questions", desc: "Full subject or topic coverage" },
  { id: "RANDOM_N", label: "Random N", desc: "Shuffled drill set" },
  { id: "ONE_MARK", label: "1-mark only", desc: "Quick recall & speed" },
  { id: "TWO_MARK", label: "2-mark only", desc: "Deep analytical problems" },
  { id: "NAT_ONLY", label: "NAT only", desc: "Numerical keypad practice" },
];

export function TestBuilder({ subjects }: { subjects: SubjectOption[] }) {
  const router = useRouter();
  const { data: session } = useSession();

  const [subjectId, setSubjectId] = useState<string>("all");
  const [topicId, setTopicId] = useState<string>("all");
  const [filterChoice, setFilterChoice] = useState<FilterChoice>("ALL");
  const [randomCount, setRandomCount] = useState<number>(10);
  const [mode, setMode] = useState<"PRACTICE" | "EXAM">("PRACTICE");
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedSubject = useMemo(
    () => subjects.find((s) => s.id === subjectId) ?? null,
    [subjects, subjectId]
  );

  const availableTopics = selectedSubject?.topics ?? [];

  const preview = useMemo(() => {
    const scopeStats =
      topicId !== "all" && selectedSubject
        ? selectedSubject.topics.find((t) => t.id === topicId)?.stats
        : selectedSubject
        ? selectedSubject.stats
        : subjects.reduce(
            (acc, s) => ({
              count: acc.count + s.stats.count,
              totalMarks: acc.totalMarks + s.stats.totalMarks,
              oneMark: acc.oneMark + s.stats.oneMark,
              twoMark: acc.twoMark + s.stats.twoMark,
              nat: acc.nat + s.stats.nat,
            }),
            { count: 0, totalMarks: 0, oneMark: 0, twoMark: 0, nat: 0 }
          );

    if (!scopeStats) return { questions: 0, marks: 0, seconds: 0, estimated: false };

    let questions = scopeStats.count;
    let marks = scopeStats.totalMarks;
    let estimated = false;

    if (filterChoice === "ONE_MARK") {
      questions = scopeStats.oneMark;
      marks = scopeStats.oneMark;
    } else if (filterChoice === "TWO_MARK") {
      questions = scopeStats.twoMark;
      marks = scopeStats.twoMark * 2;
    } else if (filterChoice === "NAT_ONLY") {
      questions = scopeStats.nat;
      const avg = scopeStats.count > 0 ? scopeStats.totalMarks / scopeStats.count : 1.5;
      marks = Math.round(questions * avg);
      estimated = questions > 0;
    } else if (filterChoice === "RANDOM_N") {
      questions = Math.min(scopeStats.count, randomCount);
      const avg = scopeStats.count > 0 ? scopeStats.totalMarks / scopeStats.count : 1.5;
      marks = Math.round(questions * avg);
      estimated = questions > 0;
    }

    return {
      questions,
      marks,
      seconds: computeTimeLimitSeconds(marks),
      estimated,
    };
  }, [subjects, selectedSubject, topicId, filterChoice, randomCount]);

  function handleSelectSubject(id: string) {
    setSubjectId(id);
    setTopicId("all");
    setError(null);
  }

  async function handleStart() {
    if (!session?.user) {
      router.push("/login?callbackUrl=/");
      return;
    }

    setError(null);
    setStarting(true);

    const filterType =
      filterChoice === "ALL"
        ? topicId !== "all"
          ? "TOPIC"
          : "SUBJECT"
        : filterChoice;

    const scopeName =
      topicId !== "all" && selectedSubject
        ? selectedSubject.topics.find((t) => t.id === topicId)?.name ?? "Topic"
        : selectedSubject
        ? selectedSubject.name
        : "All Subjects";

    const suffix =
      filterChoice === "ALL"
        ? ""
        : filterChoice === "RANDOM_N"
        ? ` — Random ${randomCount}`
        : ` — ${TEST_TYPES.find((t) => t.id === filterChoice)?.label}`;

    try {
      const res = await fetch("/api/test-sets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: `${scopeName}${suffix}`,
          filterType,
          subjectId: subjectId === "all" ? undefined : subjectId,
          topicId: topicId === "all" ? undefined : topicId,
          count: filterChoice === "RANDOM_N" ? randomCount : undefined,
          mode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to start test.");
        return;
      }
      router.push(`/test/${data.attemptId}`);
    } catch {
      setError("Network error while starting test.");
    } finally {
      setStarting(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      {/* Left: Selection Controls */}
      <div className="space-y-6 lg:col-span-2">
        {/* Step 1: Subject */}
        <section className="rounded-xl border border-line bg-surface p-5">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-ink">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-accent-soft font-mono text-xs text-accent">
              1
            </span>
            Choose Subject
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => handleSelectSubject("all")}
              className={`rounded-lg border p-3.5 text-left transition ${
                subjectId === "all"
                  ? "border-accent bg-accent-soft/70 ring-1 ring-accent"
                  : "border-line bg-canvas hover:bg-surface-muted"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-ink">All Subjects</span>
                <span className="rounded bg-surface px-1.5 py-0.5 font-mono text-xs text-ink-muted">
                  {subjects.reduce((acc, s) => acc + s.stats.count, 0)} Qs
                </span>
              </div>
              <p className="mt-1 text-xs text-ink-muted">
                Mix questions across every available subject
              </p>
            </button>

            {subjects.map((subject) => (
              <button
                key={subject.id}
                type="button"
                onClick={() => handleSelectSubject(subject.id)}
                className={`rounded-lg border p-3.5 text-left transition ${
                  subjectId === subject.id
                    ? "border-accent bg-accent-soft/70 ring-1 ring-accent"
                    : "border-line bg-canvas hover:bg-surface-muted"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-ink">{subject.name}</span>
                  <span className="shrink-0 rounded bg-surface px-1.5 py-0.5 font-mono text-xs text-ink-muted">
                    {subject.stats.count} Qs
                  </span>
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-ink-muted">
                  {subject.description || `${subject.topics.length} topics`}
                </p>
              </button>
            ))}
          </div>
        </section>

        {/* Step 2: Topic */}
        <section className="rounded-xl border border-line bg-surface p-5">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-ink">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-accent-soft font-mono text-xs text-accent">
              2
            </span>
            Choose Topic
          </div>
          {!selectedSubject ? (
            <p className="text-sm text-ink-muted">
              Select a specific subject above to filter by topic, or keep <strong>All Subjects</strong>.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setTopicId("all")}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                  topicId === "all"
                    ? "border-accent bg-accent text-white"
                    : "border-line bg-canvas text-ink hover:bg-surface-muted"
                }`}
              >
                All topics ({selectedSubject.stats.count})
              </button>
              {availableTopics.map((topic) => (
                <button
                  key={topic.id}
                  type="button"
                  onClick={() => setTopicId(topic.id)}
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                    topicId === topic.id
                      ? "border-accent bg-accent text-white"
                      : "border-line bg-canvas text-ink hover:bg-surface-muted"
                  }`}
                >
                  {topic.name} ({topic.stats.count})
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Step 3: Test Type */}
        <section className="rounded-xl border border-line bg-surface p-5">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-ink">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-accent-soft font-mono text-xs text-accent">
              3
            </span>
            Test Type & Mode
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {TEST_TYPES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilterChoice(t.id)}
                className={`rounded-lg border px-3 py-2.5 text-left transition ${
                  filterChoice === t.id
                    ? "border-accent bg-accent-soft/70 ring-1 ring-accent"
                    : "border-line bg-canvas hover:bg-surface-muted"
                }`}
              >
                <div className="text-sm font-medium text-ink">{t.label}</div>
                <div className="text-xs text-ink-muted">{t.desc}</div>
              </button>
            ))}
          </div>

          {filterChoice === "RANDOM_N" && (
            <div className="mt-4 flex items-center gap-3 rounded-lg border border-line bg-surface-muted px-3.5 py-2.5">
              <label htmlFor="randomN" className="text-xs font-medium text-ink">
                Number of questions:
              </label>
              <input
                id="randomN"
                type="number"
                min={1}
                max={100}
                value={randomCount}
                onChange={(e) =>
                  setRandomCount(Math.max(1, Math.min(100, Number(e.target.value) || 1)))
                }
                className="w-20 rounded border border-line bg-surface px-2 py-1 font-mono text-sm text-ink"
              />
            </div>
          )}

          <div className="mt-4 border-t border-line pt-4">
            <span className="mb-2 block text-xs font-medium text-ink-muted">Starting mode</span>
            <div className="grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setMode("PRACTICE")}
                className={`rounded-lg border px-3.5 py-2.5 text-left transition ${
                  mode === "PRACTICE"
                    ? "border-accent bg-accent-soft/70 ring-1 ring-accent"
                    : "border-line bg-canvas hover:bg-surface-muted"
                }`}
              >
                <div className="text-sm font-semibold text-ink">Practice Mode</div>
                <div className="text-xs text-ink-muted">
                  Untimed · Instant feedback & step-by-step solution
                </div>
              </button>
              <button
                type="button"
                onClick={() => setMode("EXAM")}
                className={`rounded-lg border px-3.5 py-2.5 text-left transition ${
                  mode === "EXAM"
                    ? "border-accent bg-accent-soft/70 ring-1 ring-accent"
                    : "border-line bg-canvas hover:bg-surface-muted"
                }`}
              >
                <div className="text-sm font-semibold text-ink">Exam Mode</div>
                <div className="text-xs text-ink-muted">
                  Real GATE timer, reveals results only on submit
                </div>
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Right: Summary Card */}
      <aside className="lg:sticky lg:top-20 lg:self-start">
        <div className="rounded-xl border border-line bg-surface p-5 shadow-sm">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-muted">
            Test Summary
          </h2>

          <dl className="mt-4 space-y-3 border-b border-line pb-4 text-sm">
            <div className="flex items-center justify-between">
              <dt className="flex items-center gap-2 text-ink-muted">
                <FileText className="h-4 w-4" />
                Questions
              </dt>
              <dd className="font-mono font-semibold text-ink">{preview.questions}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="flex items-center gap-2 text-ink-muted">
                <Target className="h-4 w-4" />
                Total marks
              </dt>
              <dd className="font-mono font-semibold text-ink">
                {preview.estimated ? `~${preview.marks}` : preview.marks}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="flex items-center gap-2 text-ink-muted">
                <Clock className="h-4 w-4" />
                Time allowed
              </dt>
              <dd className="font-mono font-semibold text-ink">
                {mode === "PRACTICE" ? "No timer" : formatMinutesLabel(preview.seconds)}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="flex items-center gap-2 text-ink-muted">
                <Layers className="h-4 w-4" />
                Mode
              </dt>
              <dd className="font-medium text-ink">
                {mode === "PRACTICE" ? "Practice" : "Exam"}
              </dd>
            </div>
          </dl>

          <p className="mt-3 text-xs leading-relaxed text-ink-muted">
            {mode === "PRACTICE" ? (
              <>
                <strong className="text-ink">Practice Mode</strong> has no countdown timer and shows a
                step-by-step solution after checking every answer.
              </>
            ) : (
              <>
                Exam timer uses the official GATE ratio of{" "}
                <strong className="font-mono text-ink">1.8 min/mark</strong>.
              </>
            )}{" "}
            MCQ wrong answers incur <span className="font-mono">-1/3</span> (1M) or{" "}
            <span className="font-mono">-2/3</span> (2M). MSQ & NAT have zero negative marking.
          </p>

          {error && (
            <div
              role="alert"
              className="mt-3 flex items-start gap-2 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="button"
            disabled={starting || preview.questions === 0}
            onClick={handleStart}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Play className="h-4 w-4" />
            {starting
              ? "Preparing test..."
              : session?.user
              ? "Start Test"
              : "Sign in to Start"}
          </button>

          {preview.questions === 0 && (
            <p className="mt-2 text-center text-xs text-ink-muted">
              No approved questions match this filter yet.
            </p>
          )}
        </div>
      </aside>
    </div>
  );
}
