"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Bookmark,
  CheckCircle2,
  Clock,
  Flag,
  LayoutGrid,
  Loader2,
  MinusCircle,
  RotateCcw,
  Save,
  Sparkles,
  XCircle,
} from "lucide-react";
import {
  formatAnswerDisplay,
  formatDuration,
  formatMarks,
  formatSignedMarks,
} from "@/lib/format";
import type { CorrectAnswerValue, QuestionTypeValue, UserAnswerValue } from "@/lib/marking";

export interface ReviewItem {
  id: string;
  questionId: string;
  questionOrder: number;
  answer: UserAnswerValue;
  isCorrect: boolean | null;
  marksAwarded: number;
  timeSpentSeconds: number;
  markedForReview: boolean;
  bookmarked: boolean;
  note: string;
  question: {
    source: string;
    marks: number;
    type: QuestionTypeValue;
    bodyHtml: string;
    options: Array<{ label?: string | null; textHtml: string }>;
    correctAnswer: CorrectAnswerValue;
    explanationHtml: string;
    subjectName: string;
    topicName: string;
  };
}

export interface ReviewSummary {
  id: string;
  testSetId: string;
  title: string;
  mode: "PRACTICE" | "EXAM";
  status: string;
  score: number;
  totalMarks: number;
  timeUsedSeconds: number;
  timeLimitSeconds: number;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  accuracy: number;
}

type FilterKey = "ALL" | "CORRECT" | "WRONG" | "UNANSWERED" | "MARKED";

export function ResultReview({
  summary,
  initialItems,
}: {
  summary: ReviewSummary;
  initialItems: ReviewItem[];
}) {
  const router = useRouter();
  const [items, setItems] = useState<ReviewItem[]>(initialItems);
  const [filter, setFilter] = useState<FilterKey>("ALL");
  const [savingNoteId, setSavingNoteId] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [explainingIds, setExplainingIds] = useState<Record<string, boolean>>({});
  const [explainErrors, setExplainErrors] = useState<Record<string, string>>({});

  async function handleExplain(questionId: string) {
    setExplainingIds((prev) => ({ ...prev, [questionId]: true }));
    setExplainErrors((prev) => {
      const next = { ...prev };
      delete next[questionId];
      return next;
    });
    try {
      const res = await fetch(`/api/questions/${questionId}/explain`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attemptId: summary.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setExplainErrors((prev) => ({
          ...prev,
          [questionId]: data.error || "Could not generate explanation.",
        }));
        return;
      }
      if (data.explanationHtml) {
        setItems((prev) =>
          prev.map((it) =>
            it.questionId === questionId
              ? {
                  ...it,
                  question: { ...it.question, explanationHtml: data.explanationHtml },
                }
              : it
          )
        );
      }
    } catch {
      setExplainErrors((prev) => ({
        ...prev,
        [questionId]: "Network error while generating explanation.",
      }));
    } finally {
      setExplainingIds((prev) => ({ ...prev, [questionId]: false }));
    }
  }

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (filter === "CORRECT") return item.isCorrect === true;
      if (filter === "WRONG") return item.isCorrect === false;
      if (filter === "UNANSWERED") return item.isCorrect === null;
      if (filter === "MARKED") return item.markedForReview;
      return true;
    });
  }, [items, filter]);

  async function handleToggleBookmark(questionId: string) {
    const res = await fetch("/api/bookmarks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ questionId }),
    });
    if (res.ok) {
      const data = await res.json();
      setItems((prev) =>
        prev.map((it) =>
          it.questionId === questionId ? { ...it, bookmarked: data.bookmarked } : it
        )
      );
    }
  }

  async function handleSaveNote(questionId: string, content: string) {
    setSavingNoteId(questionId);
    try {
      await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId, content }),
      });
    } finally {
      setSavingNoteId(null);
    }
  }

  async function handleRetake() {
    setActionLoading("retake");
    try {
      const res = await fetch("/api/test-sets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filterType: "CUSTOM",
          testSetId: summary.testSetId,
          mode: summary.mode,
        }),
      });
      const data = await res.json();
      if (res.ok) router.push(`/test/${data.attemptId}`);
    } finally {
      setActionLoading(null);
    }
  }

  async function handleRetryWrong() {
    setActionLoading("wrong");
    try {
      const res = await fetch("/api/test-sets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filterType: "RETRY_WRONG",
          sourceAttemptId: summary.id,
          mode: "PRACTICE",
        }),
      });
      const data = await res.json();
      if (res.ok) router.push(`/test/${data.attemptId}`);
    } finally {
      setActionLoading(null);
    }
  }

  const pct =
    summary.totalMarks > 0
      ? Math.round((summary.score / summary.totalMarks) * 1000) / 10
      : 0;

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      {/* Header */}
      <div className="rounded-xl border border-line bg-surface p-6 shadow-xs">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="font-mono text-xs font-medium uppercase tracking-wide text-accent">
              {summary.status === "AUTO_SUBMITTED" ? "Auto-submitted on timeout" : "Result & Review"}
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">
              {summary.title}
            </h1>
            <p className="mt-1 text-xs text-ink-muted">
              Mode: {summary.mode === "PRACTICE" ? "Practice (Untimed)" : `Exam · Time limit: ${formatDuration(summary.timeLimitSeconds)}`}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={actionLoading !== null}
              onClick={handleRetake}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 py-2 text-xs font-medium text-ink transition hover:bg-surface-muted disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {actionLoading === "retake" ? "Starting..." : "Retake this set"}
            </button>

            {summary.wrongCount > 0 && (
              <button
                type="button"
                disabled={actionLoading !== null}
                onClick={handleRetryWrong}
                className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-accent-hover disabled:opacity-50"
              >
                <XCircle className="h-3.5 w-3.5" />
                {actionLoading === "wrong"
                  ? "Starting..."
                  : `Retry wrong (${summary.wrongCount})`}
              </button>
            )}

            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 py-2 text-xs font-medium text-ink transition hover:bg-surface-muted"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Choose another set
            </Link>
          </div>
        </div>

        {/* Metrics */}
        <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-lg border border-line bg-surface-muted p-3">
            <dt className="text-xs text-ink-muted">Score</dt>
            <dd className="mt-1 font-mono text-xl font-bold text-ink">
              {formatMarks(summary.score)}
              <span className="text-sm font-normal text-ink-muted">/{summary.totalMarks}</span>
            </dd>
            <span className="font-mono text-[11px] text-ink-muted">{pct}%</span>
          </div>

          <div className="rounded-lg border border-line bg-surface-muted p-3">
            <dt className="flex items-center gap-1 text-xs text-ink-muted">
              <Clock className="h-3 w-3" /> Time used
            </dt>
            <dd className="mt-1 font-mono text-xl font-semibold text-ink">
              {formatDuration(summary.timeUsedSeconds)}
            </dd>
          </div>

          <div className="rounded-lg border border-line bg-surface-muted p-3">
            <dt className="text-xs text-ink-muted">Accuracy</dt>
            <dd className="mt-1 font-mono text-xl font-semibold text-accent">
              {summary.accuracy}%
            </dd>
            <span className="text-[11px] text-ink-muted">on attempted</span>
          </div>

          <div className="rounded-lg border border-line bg-surface-muted p-3">
            <dt className="text-xs text-ink-muted">Correct</dt>
            <dd className="mt-1 font-mono text-xl font-semibold text-emerald-600 dark:text-emerald-400">
              {summary.correctCount}
            </dd>
          </div>

          <div className="rounded-lg border border-line bg-surface-muted p-3">
            <dt className="text-xs text-ink-muted">Wrong</dt>
            <dd className="mt-1 font-mono text-xl font-semibold text-rose-600 dark:text-rose-400">
              {summary.wrongCount}
            </dd>
          </div>

          <div className="rounded-lg border border-line bg-surface-muted p-3">
            <dt className="text-xs text-ink-muted">Not attempted</dt>
            <dd className="mt-1 font-mono text-xl font-semibold text-amber-600 dark:text-amber-400">
              {summary.unansweredCount}
            </dd>
          </div>
        </dl>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { key: "ALL", label: `All (${items.length})` },
            { key: "CORRECT", label: `Correct (${summary.correctCount})` },
            { key: "WRONG", label: `Wrong (${summary.wrongCount})` },
            { key: "UNANSWERED", label: `Not attempted (${summary.unansweredCount})` },
            {
              key: "MARKED",
              label: `Marked (${items.filter((i) => i.markedForReview).length})`,
            },
          ] as Array<{ key: FilterKey; label: string }>
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
              filter === tab.key
                ? "border-accent bg-accent text-white"
                : "border-line bg-surface text-ink hover:bg-surface-muted"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Detailed breakdown */}
      <div className="space-y-4">
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-line bg-surface p-8 text-center text-sm text-ink-muted">
            No questions match this filter.
          </div>
        ) : (
          filtered.map((item) => {
            const statusIcon =
              item.isCorrect === true ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              ) : item.isCorrect === false ? (
                <XCircle className="h-4 w-4 text-rose-600 dark:text-rose-400" />
              ) : (
                <MinusCircle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              );

            return (
              <article
                key={item.id}
                className="rounded-xl border border-line bg-surface p-5 shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {statusIcon}
                    <span className="font-mono text-sm font-semibold text-ink">
                      Q{item.questionOrder + 1}
                    </span>
                    <span className="rounded bg-accent-soft px-2 py-0.5 font-mono text-xs font-semibold text-accent">
                      {item.question.type}
                    </span>
                    <span className="rounded border border-line px-2 py-0.5 text-xs text-ink-muted">
                      {item.question.source}
                    </span>
                    <span className="text-xs text-ink-muted">
                      {item.question.subjectName} · {item.question.topicName}
                    </span>
                    {item.markedForReview && (
                      <span className="inline-flex items-center gap-1 rounded bg-violet-100 px-2 py-0.5 text-[11px] font-medium text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
                        <Flag className="h-3 w-3" /> Marked
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs text-ink-muted">
                      {formatDuration(item.timeSpentSeconds)}
                    </span>
                    <span
                      className={`font-mono text-sm font-semibold ${
                        item.marksAwarded > 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : item.marksAwarded < 0
                          ? "text-rose-600 dark:text-rose-400"
                          : "text-ink-muted"
                      }`}
                    >
                      {formatSignedMarks(item.marksAwarded)} / {item.question.marks}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleToggleBookmark(item.questionId)}
                      aria-label={item.bookmarked ? "Remove bookmark" : "Bookmark question"}
                      className={`rounded-md border p-1.5 transition ${
                        item.bookmarked
                          ? "border-amber-400 bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-300"
                          : "border-line text-ink-muted hover:bg-surface-muted"
                      }`}
                    >
                      <Bookmark className={`h-3.5 w-3.5 ${item.bookmarked ? "fill-current" : ""}`} />
                    </button>
                  </div>
                </div>

                <div
                  className="question-prose mt-4"
                  dangerouslySetInnerHTML={{ __html: item.question.bodyHtml }}
                />

                <div className="mt-4 grid gap-3 rounded-lg border border-line bg-surface-muted p-3 text-sm sm:grid-cols-2">
                  <div>
                    <span className="block text-xs text-ink-muted">Your answer</span>
                    <strong className="font-mono text-ink">
                      {formatAnswerDisplay(item.question.type, item.answer)}
                    </strong>
                  </div>
                  <div>
                    <span className="block text-xs text-ink-muted">Correct answer</span>
                    <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                      {formatAnswerDisplay(item.question.type, item.question.correctAnswer)}
                    </strong>
                  </div>
                </div>

                {item.question.explanationHtml && item.question.explanationHtml.trim().length > 0 ? (
                  <div className="mt-4 rounded-lg border border-line bg-canvas p-4">
                    <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-muted">
                      <Sparkles className="h-3.5 w-3.5 text-accent" />
                      Explanation
                    </p>
                    <div
                      className="question-prose text-sm"
                      dangerouslySetInnerHTML={{ __html: item.question.explanationHtml }}
                    />
                  </div>
                ) : (
                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={Boolean(explainingIds[item.questionId])}
                      onClick={() => handleExplain(item.questionId)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-canvas px-3 py-1.5 text-xs font-medium text-ink transition hover:bg-surface-muted disabled:opacity-50"
                    >
                      {explainingIds[item.questionId] ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
                          Generating solution...
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-3.5 w-3.5 text-accent" />
                          Explain solution
                        </>
                      )}
                    </button>
                    {explainErrors[item.questionId] && (
                      <span className="text-xs text-rose-600 dark:text-rose-400">
                        {explainErrors[item.questionId]}
                      </span>
                    )}
                  </div>
                )}

                {/* Personal note */}
                <div className="mt-4">
                  <label className="mb-1 block text-xs font-medium text-ink-muted">
                    Personal note
                  </label>
                  <div className="flex gap-2">
                    <textarea
                      rows={2}
                      value={item.note}
                      onChange={(e) => {
                        const val = e.target.value;
                        setItems((prev) =>
                          prev.map((it) =>
                            it.questionId === item.questionId ? { ...it, note: val } : it
                          )
                        );
                      }}
                      placeholder="Write a quick takeaway or formula to remember..."
                      className="flex-1 rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-ink focus:border-accent"
                    />
                    <button
                      type="button"
                      disabled={savingNoteId === item.questionId}
                      onClick={() => handleSaveNote(item.questionId, item.note)}
                      className="inline-flex h-fit items-center gap-1 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-medium text-ink transition hover:bg-surface-muted disabled:opacity-50"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {savingNoteId === item.questionId ? "Saving" : "Save"}
                    </button>
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
