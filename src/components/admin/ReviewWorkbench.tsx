"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Loader2,
  Save,
  X,
} from "lucide-react";
import { formatAnswerDisplay } from "@/lib/format";
import type { CorrectAnswerValue, QuestionTypeValue } from "@/lib/marking";

interface TopicRef {
  id: string;
  name: string;
}

interface SubjectRef {
  id: string;
  name: string;
  topics: TopicRef[];
}

interface DraftQuestion {
  id: string;
  subjectId: string;
  topicId: string;
  source: string;
  year: number | null;
  marks: 1 | 2;
  type: QuestionTypeValue;
  bodyHtml: string;
  options: Array<{ label?: string | null; textHtml: string }>;
  correctAnswer: CorrectAnswerValue;
  recomputedAnswer: CorrectAnswerValue;
  explanationHtml: string;
  status: "DRAFT" | "APPROVED" | "REJECTED";
  confidence: "HIGH" | "MEDIUM" | "LOW";
  flags: string[];
  originalExcerpt: string | null;
  originalPage: number | null;
  originalImagePaths: string[];
  reviewNote: string | null;
}

interface ImportDetail {
  id: string;
  type: "PDF" | "URL";
  filename: string | null;
  url: string | null;
  storagePath: string | null;
  status: string;
  skippedItems: Array<{ reference: string; reason: string; excerpt: string }>;
  stats: {
    totalFound: number;
    draftCount: number;
    approvedCount: number;
    rejectedCount: number;
    skippedCount: number;
    flaggedCount: number;
  };
}

function encodeAnswerInput(type: QuestionTypeValue, val: CorrectAnswerValue): string {
  if (val === null || val === undefined) return "";
  if (type === "MCQ") return String(val);
  return JSON.stringify(val);
}

function parseAnswerInput(
  type: QuestionTypeValue,
  raw: string
): { ok: true; value: CorrectAnswerValue } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (trimmed === "") return { ok: true, value: null };
  try {
    if (type === "MCQ") {
      const n = Number(trimmed);
      if (!Number.isInteger(n) || n < 0) return { ok: false, error: "MCQ answer must be a 0-based integer index." };
      return { ok: true, value: n };
    }
    if (type === "MSQ") {
      const parsed = JSON.parse(trimmed);
      if (!Array.isArray(parsed) || !parsed.every((v) => Number.isInteger(v) && v >= 0)) {
        return { ok: false, error: "MSQ answer must be a JSON array of 0-based indices, e.g. [0,2]." };
      }
      return { ok: true, value: [...new Set(parsed)].sort((a, b) => a - b) };
    }
    // NAT
    const parsed = JSON.parse(trimmed);
    if (typeof parsed === "number" && Number.isFinite(parsed)) {
      return { ok: true, value: parsed };
    }
    if (
      Array.isArray(parsed) &&
      parsed.length === 2 &&
      typeof parsed[0] === "number" &&
      typeof parsed[1] === "number"
    ) {
      return { ok: true, value: [Math.min(parsed[0], parsed[1]), Math.max(parsed[0], parsed[1])] };
    }
    return { ok: false, error: "NAT answer must be a number (e.g. 42) or range (e.g. [2.4,2.6])." };
  } catch {
    return { ok: false, error: "Invalid answer format." };
  }
}

function QuestionReviewCard({
  question,
  subjects,
  pdfUrl,
  onUpdated,
}: {
  question: DraftQuestion;
  subjects: SubjectRef[];
  pdfUrl: string | null;
  onUpdated: (updated: DraftQuestion) => void;
}) {
  const [form, setForm] = useState(question);
  const [answerText, setAnswerText] = useState(
    encodeAnswerInput(question.type, question.correctAnswer)
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedSubject = subjects.find((s) => s.id === form.subjectId);
  const topics = selectedSubject?.topics ?? [];

  async function persist(statusOverride?: "DRAFT" | "APPROVED" | "REJECTED") {
    setError(null);
    const parsedAnswer = parseAnswerInput(form.type, answerText);
    if (!parsedAnswer.ok) {
      setError(parsedAnswer.error);
      return;
    }

    const nextStatus = statusOverride ?? form.status;
    if (nextStatus === "APPROVED" && parsedAnswer.value === null) {
      setError("Enter a valid answer key before approving.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/admin/questions/${form.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subjectId: form.subjectId,
          topicId: form.topicId,
          source: form.source,
          year: form.year,
          marks: form.marks,
          type: form.type,
          bodyHtml: form.bodyHtml,
          options: form.options,
          correctAnswer: parsedAnswer.value,
          explanationHtml: form.explanationHtml,
          status: nextStatus,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to save question.");
        return;
      }
      setForm(data.question);
      onUpdated(data.question);
    } finally {
      setSaving(false);
    }
  }

  return (
    <article className="rounded-xl border border-line bg-surface shadow-xs">
      {/* Status & Flags Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
              form.status === "APPROVED"
                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                : form.status === "REJECTED"
                ? "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
            }`}
          >
            {form.status}
          </span>
          <span className="rounded bg-surface-muted px-2 py-0.5 font-mono text-xs text-ink-muted">
            Confidence: {form.confidence}
          </span>
          {form.flags.map((flag) => (
            <span
              key={flag}
              className="inline-flex items-center gap-1 rounded bg-rose-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
            >
              <AlertTriangle className="h-3 w-3" />
              {flag}
            </span>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => persist()}
            className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            Save
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => persist("REJECTED")}
            className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-50 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
          >
            <X className="h-3.5 w-3.5" />
            Reject
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => persist("APPROVED")}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <Check className="h-3.5 w-3.5" />
            Approve
          </button>
        </div>
      </div>

      {error && (
        <div className="mx-5 mt-3 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Side-by-side layout */}
      <div className="grid divide-y divide-line lg:grid-cols-2 lg:divide-x lg:divide-y-0">
        {/* Left: Original Source */}
        <div className="space-y-3 bg-canvas/60 p-5">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
            Original Source {form.originalPage ? `(Page ${form.originalPage})` : ""}
          </h3>
          <div className="max-h-72 overflow-y-auto rounded-lg border border-line bg-surface p-3 font-mono text-xs leading-relaxed text-ink">
            {form.originalExcerpt || "No raw excerpt recorded."}
          </div>

          {pdfUrl && (
            <div className="overflow-hidden rounded-lg border border-line bg-surface">
              <iframe
                title={`Original PDF preview page ${form.originalPage ?? 1}`}
                src={`${pdfUrl}#page=${form.originalPage ?? 1}`}
                className="h-72 w-full"
              />
            </div>
          )}

          {form.recomputedAnswer !== null && form.recomputedAnswer !== undefined && (
            <div className="rounded-lg border border-line bg-surface p-3 text-xs">
              <span className="text-ink-muted">Gemini re-computed answer: </span>
              <strong className="font-mono text-ink">
                {formatAnswerDisplay(form.type, form.recomputedAnswer)}
              </strong>
            </div>
          )}
        </div>

        {/* Right: Editable Extracted Question */}
        <div className="space-y-4 p-5">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
            Extracted Question (Editable)
          </h3>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-ink-muted">Subject</label>
              <select
                value={form.subjectId}
                onChange={(e) => {
                  const nextSub = subjects.find((s) => s.id === e.target.value);
                  setForm((f) => ({
                    ...f,
                    subjectId: e.target.value,
                    topicId: nextSub?.topics[0]?.id ?? f.topicId,
                  }));
                }}
                className="w-full rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink-muted">Topic</label>
              <select
                value={form.topicId}
                onChange={(e) => setForm((f) => ({ ...f, topicId: e.target.value }))}
                className="w-full rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink"
              >
                {topics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-ink-muted">Source</label>
              <input
                type="text"
                value={form.source}
                onChange={(e) => setForm((f) => ({ ...f, source: e.target.value }))}
                className="w-full rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink-muted">Type</label>
              <select
                value={form.type}
                onChange={(e) => setForm((f) => ({ ...f, type: e.target.value as QuestionTypeValue }))}
                className="w-full rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink"
              >
                <option value="MCQ">MCQ</option>
                <option value="MSQ">MSQ</option>
                <option value="NAT">NAT</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink-muted">Marks</label>
              <select
                value={form.marks}
                onChange={(e) =>
                  setForm((f) => ({ ...f, marks: Number(e.target.value) === 2 ? 2 : 1 }))
                }
                className="w-full rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink"
              >
                <option value={1}>1</option>
                <option value={2}>2</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-ink-muted">
              Question HTML (supports &lt;table&gt; and &lt;pre&gt;&lt;code&gt;)
            </label>
            <textarea
              rows={4}
              value={form.bodyHtml}
              onChange={(e) => setForm((f) => ({ ...f, bodyHtml: e.target.value }))}
              className="w-full rounded-lg border border-line bg-canvas p-2.5 font-mono text-xs text-ink"
            />
            <div
              className="question-prose mt-2 rounded-lg border border-dashed border-line bg-canvas p-3 text-xs"
              dangerouslySetInnerHTML={{ __html: form.bodyHtml }}
            />
          </div>

          {form.type !== "NAT" && (
            <div className="space-y-2">
              <span className="block text-xs font-medium text-ink-muted">Options</span>
              {form.options.map((opt, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <span className="w-6 font-mono text-xs font-semibold text-ink-muted">
                    {idx}:
                  </span>
                  <input
                    type="text"
                    value={opt.textHtml}
                    onChange={(e) => {
                      const next = [...form.options];
                      next[idx] = { ...opt, textHtml: e.target.value };
                      setForm((f) => ({ ...f, options: next }));
                    }}
                    className="flex-1 rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink"
                  />
                </div>
              ))}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-ink-muted">
              Correct answer{" "}
              <span className="font-mono text-[11px]">
                ({form.type === "MCQ" ? "0-based index e.g. 1" : form.type === "MSQ" ? "JSON array e.g. [0,2]" : "number or [low,high]"})
              </span>
            </label>
            <input
              type="text"
              value={answerText}
              onChange={(e) => setAnswerText(e.target.value)}
              placeholder="Null / missing key"
              className="w-full rounded-lg border border-line bg-canvas px-2.5 py-1.5 font-mono text-xs text-ink"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-ink-muted">
              Explanation HTML
            </label>
            <textarea
              rows={2}
              value={form.explanationHtml}
              onChange={(e) => setForm((f) => ({ ...f, explanationHtml: e.target.value }))}
              className="w-full rounded-lg border border-line bg-canvas p-2.5 font-mono text-xs text-ink"
            />
          </div>
        </div>
      </div>
    </article>
  );
}

export function ReviewWorkbench({ importId }: { importId: string }) {
  const [importDetail, setImportDetail] = useState<ImportDetail | null>(null);
  const [questions, setQuestions] = useState<DraftQuestion[]>([]);
  const [subjects, setSubjects] = useState<SubjectRef[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/imports/${importId}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load import");
      setImportDetail(data.importRecord);
      setQuestions(data.questions);
      setSubjects(data.subjects);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error loading review workbench");
    } finally {
      setLoading(false);
    }
  }, [importId]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-sm text-ink-muted">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Loading review workbench…
      </div>
    );
  }

  if (error || !importDetail) {
    return (
      <div className="rounded-xl border border-red-300 bg-red-50 p-6 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
        {error || "Import not found."}
      </div>
    );
  }

  const pdfUrl = importDetail.storagePath ? `/api/uploads/${importDetail.storagePath}` : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/admin/imports"
            className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Imports
          </Link>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">
            Review: {importDetail.filename || importDetail.url}
          </h1>
          <p className="mt-0.5 font-mono text-xs text-ink-muted">
            Draft: {questions.filter((q) => q.status === "DRAFT").length} · Approved:{" "}
            {questions.filter((q) => q.status === "APPROVED").length} · Rejected:{" "}
            {questions.filter((q) => q.status === "REJECTED").length} · Skipped:{" "}
            {importDetail.skippedItems.length}
          </p>
        </div>
      </div>

      {/* Questions list */}
      <div className="space-y-5">
        {questions.length === 0 ? (
          <div className="rounded-xl border border-line bg-surface p-8 text-center text-sm text-ink-muted">
            No objectively gradable questions were extracted from this source.
          </div>
        ) : (
          questions.map((q) => (
            <QuestionReviewCard
              key={q.id}
              question={q}
              subjects={subjects}
              pdfUrl={pdfUrl}
              onUpdated={(updated) =>
                setQuestions((prev) => prev.map((it) => (it.id === updated.id ? updated : it)))
              }
            />
          ))
        )}
      </div>

      {/* Skipped questions report */}
      {importDetail.skippedItems.length > 0 && (
        <section className="rounded-xl border border-amber-300 bg-amber-50/50 p-5 dark:border-amber-800/70 dark:bg-amber-950/25">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-amber-900 dark:text-amber-200">
            <AlertTriangle className="h-4 w-4" />
            Skipped Questions Report ({importDetail.skippedItems.length})
          </h2>
          <p className="mb-3 text-xs text-amber-800/90 dark:text-amber-200/80">
            These questions could not be graded objectively (e.g. drawing or long written answers)
            and were excluded automatically.
          </p>
          <ul className="space-y-2">
            {importDetail.skippedItems.map((item, idx) => (
              <li
                key={idx}
                className="rounded-lg border border-amber-200 bg-surface p-3 text-xs dark:border-amber-900/60"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="font-mono text-ink">{item.reference}</strong>
                  <span className="text-amber-700 dark:text-amber-300">{item.reason}</span>
                </div>
                {item.excerpt && <p className="mt-1 text-ink-muted">{item.excerpt}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
