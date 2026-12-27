"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertTriangle,
  Bookmark,
  Loader2,
  SkipForward,
  Target,
  TrendingUp,
} from "lucide-react";
import { ScoreTrendChart } from "./ScoreTrendChart";
import { formatDuration } from "@/lib/format";

interface ProgressData {
  overview: {
    totalAttempts: number;
    totalCorrect: number;
    totalWrong: number;
    totalSkipped: number;
    overallAccuracy: number;
  };
  trend: Array<{
    attemptId: string;
    title: string;
    date: string;
    score: number;
    totalMarks: number;
    percentage: number;
    accuracy: number;
    timeUsedSeconds: number;
  }>;
  topicStats: Array<{
    topicId: string;
    topicName: string;
    subjectName: string;
    attempted: number;
    correct: number;
    wrong: number;
    skipped: number;
    accuracy: number;
    avgTimeSeconds: number;
  }>;
  weakTopics: Array<{
    topicId: string;
    topicName: string;
    subjectName: string;
    accuracy: number;
    wrong: number;
  }>;
  mostSkipped: Array<{
    questionId: string;
    source: string;
    subjectName: string;
    topicName: string;
    type: string;
    marks: number;
    bodyHtml: string;
    skipCount: number;
  }>;
  bookmarks: Array<{
    questionId: string;
    source: string;
    type: string;
    marks: number;
    subjectName: string;
    topicName: string;
    bodyHtml: string;
    note: string;
  }>;
}

export function ProgressDashboard() {
  const router = useRouter();
  const [data, setData] = useState<ProgressData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [buildingWeak, setBuildingWeak] = useState(false);

  useEffect(() => {
    fetch("/api/progress")
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to load progress data.");
        return res.json();
      })
      .then((json: ProgressData) => setData(json))
      .catch((err) => setError(err instanceof Error ? err.message : "Error"))
      .finally(() => setLoading(false));
  }, []);

  async function handlePracticeWeakTopics() {
    setBuildingWeak(true);
    setError(null);
    try {
      const res = await fetch("/api/test-sets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filterType: "WEAK_TOPICS",
          count: 10,
          mode: "PRACTICE",
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Unable to create weak-topics test.");
        return;
      }
      router.push(`/test/${json.attemptId}`);
    } finally {
      setBuildingWeak(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-sm text-ink-muted">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Loading your progress...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-red-300 bg-red-50 p-6 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
        {error || "Could not load analytics."}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header action */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">Progress Dashboard</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Score trends, topic accuracy, time management, skipped items, and saved bookmarks.
          </p>
        </div>

        <button
          type="button"
          disabled={buildingWeak || data.weakTopics.length === 0}
          onClick={handlePracticeWeakTopics}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Target className="h-4 w-4" />
          {buildingWeak ? "Building set..." : "Practice my weak topics"}
        </button>
      </div>

      {/* KPI Cards */}
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-line bg-surface p-4">
          <dt className="text-xs text-ink-muted">Tests completed</dt>
          <dd className="mt-1 font-mono text-2xl font-bold text-ink">
            {data.overview.totalAttempts}
          </dd>
        </div>
        <div className="rounded-xl border border-line bg-surface p-4">
          <dt className="text-xs text-ink-muted">Overall accuracy</dt>
          <dd className="mt-1 font-mono text-2xl font-bold text-accent">
            {data.overview.overallAccuracy}%
          </dd>
        </div>
        <div className="rounded-xl border border-line bg-surface p-4">
          <dt className="text-xs text-ink-muted">Correct answers</dt>
          <dd className="mt-1 font-mono text-2xl font-bold text-emerald-600 dark:text-emerald-400">
            {data.overview.totalCorrect}
          </dd>
        </div>
        <div className="rounded-xl border border-line bg-surface p-4">
          <dt className="text-xs text-ink-muted">Wrong / Skipped</dt>
          <dd className="mt-1 font-mono text-2xl font-bold text-ink">
            <span className="text-rose-600 dark:text-rose-400">{data.overview.totalWrong}</span>
            <span className="mx-1 text-base text-ink-muted">/</span>
            <span className="text-amber-600 dark:text-amber-400">{data.overview.totalSkipped}</span>
          </dd>
        </div>
      </dl>

      {/* Trend chart + Weak topics */}
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-xl border border-line bg-surface p-5 lg:col-span-2">
          <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-ink">
            <TrendingUp className="h-4 w-4 text-accent" />
            Score & Accuracy Trend
          </div>
          <ScoreTrendChart data={data.trend} />
        </section>

        <section className="rounded-xl border border-line bg-surface p-5">
          <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-ink">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            Weakest Topics
          </div>
          {data.weakTopics.length === 0 ? (
            <p className="text-sm text-ink-muted">
              No topic data yet. Finish a practice test to detect weak areas.
            </p>
          ) : (
            <ul className="space-y-3">
              {data.weakTopics.map((t) => (
                <li
                  key={t.topicId}
                  className="rounded-lg border border-line bg-surface-muted p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-ink">{t.topicName}</span>
                    <span className="font-mono text-xs font-semibold text-rose-600 dark:text-rose-400">
                      {t.accuracy}%
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {t.subjectName} · {t.wrong} wrong
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Topic breakdown table */}
      <section className="rounded-xl border border-line bg-surface p-5">
        <h2 className="mb-4 text-sm font-semibold text-ink">Accuracy & Time per Topic</h2>
        {data.topicStats.length === 0 ? (
          <p className="text-sm text-ink-muted">No completed attempts yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line text-xs uppercase tracking-wide text-ink-muted">
                <tr>
                  <th className="py-2 pr-4">Topic</th>
                  <th className="py-2 pr-4">Subject</th>
                  <th className="py-2 pr-4 text-right">Attempted</th>
                  <th className="py-2 pr-4 text-right">Accuracy</th>
                  <th className="py-2 pr-4 text-right">Skipped</th>
                  <th className="py-2 text-right">Avg Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.topicStats.map((row) => (
                  <tr key={row.topicId}>
                    <td className="py-2.5 pr-4 font-medium text-ink">{row.topicName}</td>
                    <td className="py-2.5 pr-4 text-ink-muted">{row.subjectName}</td>
                    <td className="py-2.5 pr-4 text-right font-mono">{row.attempted}</td>
                    <td className="py-2.5 pr-4 text-right font-mono font-semibold text-ink">
                      {row.accuracy}%
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono text-amber-600 dark:text-amber-400">
                      {row.skipped}
                    </td>
                    <td className="py-2.5 text-right font-mono text-ink-muted">
                      {formatDuration(row.avgTimeSeconds)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Most skipped + Bookmarked */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-line bg-surface p-5">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-ink">
            <SkipForward className="h-4 w-4 text-amber-500" />
            Most Skipped Questions
          </div>
          {data.mostSkipped.length === 0 ? (
            <p className="text-sm text-ink-muted">Great job — no repeatedly skipped questions.</p>
          ) : (
            <ul className="space-y-3">
              {data.mostSkipped.map((q) => (
                <li key={q.questionId} className="rounded-lg border border-line bg-canvas p-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-ink-muted">
                      {q.subjectName} · {q.topicName}
                    </span>
                    <span className="rounded bg-amber-100 px-1.5 py-0.5 font-mono font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                      Skipped {q.skipCount}×
                    </span>
                  </div>
                  <div
                    className="question-prose mt-1.5 line-clamp-2 text-xs"
                    dangerouslySetInnerHTML={{ __html: q.bodyHtml }}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-line bg-surface p-5">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-ink">
            <Bookmark className="h-4 w-4 text-accent" />
            Bookmarked Questions ({data.bookmarks.length})
          </div>
          {data.bookmarks.length === 0 ? (
            <p className="text-sm text-ink-muted">
              Save tricky questions during a test or review to find them here.
            </p>
          ) : (
            <ul className="space-y-3">
              {data.bookmarks.map((b) => (
                <li key={b.questionId} className="rounded-lg border border-line bg-canvas p-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-ink-muted">
                      {b.source} · {b.type} ({b.marks}M)
                    </span>
                    <span className="text-ink-muted">{b.topicName}</span>
                  </div>
                  <div
                    className="question-prose mt-1.5 line-clamp-2 text-xs"
                    dangerouslySetInnerHTML={{ __html: b.bodyHtml }}
                  />
                  {b.note && (
                    <p className="mt-2 rounded bg-surface-muted px-2 py-1 text-[11px] text-ink">
                      <strong>Note:</strong> {b.note}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Recent attempts */}
      {data.trend.length > 0 && (
        <section className="rounded-xl border border-line bg-surface p-5">
          <h2 className="mb-3 text-sm font-semibold text-ink">Recent Attempts</h2>
          <div className="divide-y divide-line">
            {[...data.trend].reverse().map((a) => (
              <div
                key={a.attemptId}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
              >
                <div>
                  <span className="font-medium text-ink">{a.title}</span>
                  <span className="ml-2 text-xs text-ink-muted">
                    {new Date(a.date).toLocaleDateString()}
                  </span>
                </div>
                <div className="flex items-center gap-4">
                  <span className="font-mono text-xs text-ink-muted">
                    {a.score}/{a.totalMarks} ({a.percentage}%)
                  </span>
                  <Link
                    href={`/attempts/${a.attemptId}/result`}
                    className="text-xs font-medium text-accent hover:underline"
                  >
                    Review →
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
