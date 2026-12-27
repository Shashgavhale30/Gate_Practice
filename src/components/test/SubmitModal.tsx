"use client";

import { AlertTriangle, X } from "lucide-react";

interface SubmitModalProps {
  open: boolean;
  totalQuestions: number;
  answeredCount: number;
  markedCount: number;
  submitting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function SubmitModal({
  open,
  totalQuestions,
  answeredCount,
  markedCount,
  submitting,
  onCancel,
  onConfirm,
}: SubmitModalProps) {
  if (!open) return null;

  const unansweredCount = Math.max(0, totalQuestions - answeredCount);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="submit-modal-title"
    >
      <div className="w-full max-w-md rounded-xl border border-line bg-surface p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
              <AlertTriangle className="h-5 w-5" />
            </span>
            <h2 id="submit-modal-title" className="text-lg font-semibold text-ink">
              Submit test?
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close modal"
            className="rounded-md p-1 text-ink-muted hover:bg-surface-muted"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-sm text-ink-muted">
          Once submitted, your attempt will be finalized and scored using official GATE marking rules.
        </p>

        <dl className="mt-4 grid grid-cols-3 gap-2 rounded-lg border border-line bg-surface-muted p-3 text-center">
          <div>
            <dt className="text-[11px] text-ink-muted">Answered</dt>
            <dd className="font-mono text-lg font-semibold text-emerald-600 dark:text-emerald-400">
              {answeredCount}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-ink-muted">Unanswered</dt>
            <dd className="font-mono text-lg font-semibold text-amber-600 dark:text-amber-400">
              {unansweredCount}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-ink-muted">Marked</dt>
            <dd className="font-mono text-lg font-semibold text-violet-600 dark:text-violet-400">
              {markedCount}
            </dd>
          </div>
        </dl>

        {unansweredCount > 0 && (
          <p className="mt-3 text-xs text-amber-700 dark:text-amber-300">
            You still have <strong>{unansweredCount}</strong> unanswered{" "}
            {unansweredCount === 1 ? "question" : "questions"}. Unanswered questions receive 0 marks.
          </p>
        )}

        <div className="mt-6 flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className="rounded-lg border border-line bg-surface px-4 py-2 text-sm font-medium text-ink transition hover:bg-surface-muted"
          >
            Return to test
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={onConfirm}
            className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white transition hover:bg-accent-hover disabled:opacity-60"
          >
            {submitting ? "Submitting..." : "Confirm Submit"}
          </button>
        </div>
      </div>
    </div>
  );
}
