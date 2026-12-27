"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eraser,
  Flag,
  Grid,
  Loader2,
  RefreshCw,
  Send,
  Sparkles,
  X,
  XCircle,
} from "lucide-react";
import {
  formatAnswerDisplay,
  formatDuration,
  formatMarks,
  formatNegativeRule,
  formatSignedMarks,
  optionLabel,
} from "@/lib/format";
import {
  hasUserAnswer,
  type CorrectAnswerValue,
  type QuestionTypeValue,
  type UserAnswerValue,
} from "@/lib/marking";
import { NatKeypad } from "./NatKeypad";
import { QuestionPalette, type PaletteStatusValue } from "./QuestionPalette";
import { SubmitModal } from "./SubmitModal";
import { ThemeToggle } from "@/components/layout/ThemeToggle";

export interface RunnerQuestionItem {
  id: string;
  questionId: string;
  questionOrder: number;
  answer: UserAnswerValue;
  paletteStatus: PaletteStatusValue;
  isChecked: boolean;
  isCorrect: boolean | null;
  marksAwarded: number;
  timeSpentSeconds: number;
  markedForReview: boolean;
  bookmarked: boolean;
  question: {
    id: string;
    source: string;
    year: number | null;
    marks: number;
    type: QuestionTypeValue;
    bodyHtml: string;
    options: Array<{ label?: string | null; textHtml: string }>;
    subjectName: string;
    topicName: string;
    correctAnswer?: CorrectAnswerValue;
    explanationHtml?: string;
  };
}

export interface RunnerAttemptMeta {
  id: string;
  title: string;
  mode: "PRACTICE" | "EXAM";
  status: "IN_PROGRESS" | "SUBMITTED" | "AUTO_SUBMITTED";
  score: number;
  totalMarks: number;
  timeUsedSeconds: number;
  timeLimitSeconds: number;
}

export function TestRunner({
  initialAttempt,
  initialItems,
}: {
  initialAttempt: RunnerAttemptMeta;
  initialItems: RunnerQuestionItem[];
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"PRACTICE" | "EXAM">(initialAttempt.mode);
  const [items, setItems] = useState<RunnerQuestionItem[]>(initialItems);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [runningScore, setRunningScore] = useState(initialAttempt.score);
  const [elapsedSeconds, setElapsedSeconds] = useState(initialAttempt.timeUsedSeconds);
  const [submitOpen, setSubmitOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [paletteDrawerOpen, setPaletteDrawerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [explainingIds, setExplainingIds] = useState<Record<string, boolean>>({});
  const [explainErrors, setExplainErrors] = useState<Record<string, string>>({});

  const autoSubmittedRef = useRef(false);
  const requestedExplainRef = useRef<Set<string>>(new Set());
  const elapsedRef = useRef(elapsedSeconds);
  const itemsRef = useRef(items);
  const currentIndexRef = useRef(currentIndex);

  useEffect(() => {
    elapsedRef.current = elapsedSeconds;
  }, [elapsedSeconds]);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);
  useEffect(() => {
    currentIndexRef.current = currentIndex;
  }, [currentIndex]);

  const remainingSeconds = Math.max(0, initialAttempt.timeLimitSeconds - elapsedSeconds);
  const current = items[currentIndex];

  const handleSubmitTest = useCallback(
    async (auto = false) => {
      if (submitting || autoSubmittedRef.current) return;
      autoSubmittedRef.current = true;
      setSubmitting(true);
      try {
        const res = await fetch(`/api/attempts/${initialAttempt.id}/submit`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            autoSubmitted: auto,
            timeUsedSeconds: elapsedRef.current,
          }),
        });
        if (res.ok) {
          router.push(`/attempts/${initialAttempt.id}/result`);
          router.refresh();
        } else {
          autoSubmittedRef.current = false;
          setSubmitting(false);
        }
      } catch {
        autoSubmittedRef.current = false;
        setSubmitting(false);
      }
    },
    [initialAttempt.id, router, submitting]
  );

  // Countdown timer + per-question time spent tracker
  useEffect(() => {
    const id = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
      setItems((prev) =>
        prev.map((item, idx) =>
          idx === currentIndexRef.current
            ? { ...item, timeSpentSeconds: item.timeSpentSeconds + 1 }
            : item
        )
      );
    }, 1000);
    return () => clearInterval(id);
  }, []);

  // Auto-submit when timer ends in Exam mode
  useEffect(() => {
    if (
      mode === "EXAM" &&
      initialAttempt.timeLimitSeconds > 0 &&
      remainingSeconds <= 0 &&
      !autoSubmittedRef.current
    ) {
      handleSubmitTest(true);
    }
  }, [mode, remainingSeconds, initialAttempt.timeLimitSeconds, handleSubmitTest]);

  const fetchExplanation = useCallback(
    async (questionId: string, forceRetry = false) => {
      if (!forceRetry && requestedExplainRef.current.has(questionId)) return;
      requestedExplainRef.current.add(questionId);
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
          body: JSON.stringify({ attemptId: initialAttempt.id }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setExplainErrors((prev) => ({
            ...prev,
            [questionId]: data.error || "Could not load explanation.",
          }));
          return;
        }
        if (data.explanationHtml) {
          setItems((prev) =>
            prev.map((it) =>
              it.questionId === questionId
                ? {
                    ...it,
                    question: {
                      ...it.question,
                      explanationHtml: data.explanationHtml,
                    },
                  }
                : it
            )
          );
        }
      } catch {
        setExplainErrors((prev) => ({
          ...prev,
          [questionId]: "Network error while loading solution.",
        }));
      } finally {
        setExplainingIds((prev) => ({ ...prev, [questionId]: false }));
      }
    },
    [initialAttempt.id]
  );

  // Automatically fetch a step-by-step solution for any checked Practice question missing one
  useEffect(() => {
    if (
      mode === "PRACTICE" &&
      current?.isChecked &&
      !(current.question.explanationHtml && current.question.explanationHtml.trim().length > 0)
    ) {
      fetchExplanation(current.questionId);
    }
  }, [mode, current?.questionId, current?.isChecked, current?.question.explanationHtml, fetchExplanation]);

  const syncAnswerToServer = useCallback(
    async (
      item: RunnerQuestionItem,
      overrides: {
        answer?: UserAnswerValue;
        markedForReview?: boolean;
        checkNow?: boolean;
        paletteStatus?: PaletteStatusValue;
        nextMode?: "PRACTICE" | "EXAM";
      } = {}
    ) => {
      setSaving(true);
      try {
        const res = await fetch(`/api/attempts/${initialAttempt.id}/answer`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            questionId: item.questionId,
            answer: overrides.answer !== undefined ? overrides.answer : item.answer,
            markedForReview:
              overrides.markedForReview !== undefined
                ? overrides.markedForReview
                : item.markedForReview,
            paletteStatus: overrides.paletteStatus,
            checkNow: overrides.checkNow,
            timeSpentSeconds: item.timeSpentSeconds,
            elapsedTotalSeconds: elapsedRef.current,
            mode: overrides.nextMode ?? mode,
          }),
        });
        if (!res.ok) return;
        const data = await res.json();
        setRunningScore(data.runningScore);
        setItems((prev) =>
          prev.map((it) =>
            it.questionId === item.questionId
              ? {
                  ...it,
                  answer: data.answer,
                  paletteStatus: data.paletteStatus,
                  markedForReview: data.markedForReview,
                  isChecked: data.isChecked,
                  isCorrect: data.isCorrect,
                  marksAwarded: data.marksAwarded,
                  question: {
                    ...it.question,
                    correctAnswer:
                      data.correctAnswer !== undefined
                        ? data.correctAnswer
                        : it.question.correctAnswer,
                    explanationHtml:
                      data.explanationHtml !== undefined
                        ? data.explanationHtml
                        : it.question.explanationHtml,
                  },
                }
              : it
          )
        );
        if (
          overrides.checkNow &&
          data.isChecked &&
          !(data.explanationHtml && String(data.explanationHtml).trim().length > 0)
        ) {
          fetchExplanation(item.questionId);
        }
      } finally {
        setSaving(false);
      }
    },
    [initialAttempt.id, mode, fetchExplanation]
  );

  function computePalette(
    type: QuestionTypeValue,
    answer: UserAnswerValue,
    marked: boolean
  ): PaletteStatusValue {
    const answered = hasUserAnswer(type, answer);
    if (answered && marked) return "ANSWERED_AND_MARKED";
    if (answered) return "ANSWERED";
    if (marked) return "MARKED_FOR_REVIEW";
    return "NOT_ANSWERED";
  }

  function handleNavigate(targetIdx: number) {
    if (targetIdx < 0 || targetIdx >= items.length || targetIdx === currentIndex) return;
    const leaving = items[currentIndex];
    const target = items[targetIdx];

    // Mark target as visited (NOT_ANSWERED) if previously NOT_VISITED
    if (target.paletteStatus === "NOT_VISITED") {
      setItems((prev) =>
        prev.map((it, i) => (i === targetIdx ? { ...it, paletteStatus: "NOT_ANSWERED" } : it))
      );
      syncAnswerToServer(target, { paletteStatus: "NOT_ANSWERED" });
    } else {
      syncAnswerToServer(leaving);
    }

    setCurrentIndex(targetIdx);
    setPaletteDrawerOpen(false);
  }

  function handleSelectMcq(optionIndex: number) {
    if (!current || (mode === "PRACTICE" && current.isChecked)) return;
    const paletteStatus = computePalette("MCQ", optionIndex, current.markedForReview);
    const updated = { ...current, answer: optionIndex, paletteStatus };
    setItems((prev) => prev.map((it, i) => (i === currentIndex ? updated : it)));
    syncAnswerToServer(updated, {
      answer: optionIndex,
      paletteStatus,
      checkNow: mode === "PRACTICE",
    });
  }

  function handleToggleMsq(optionIndex: number) {
    if (!current || (mode === "PRACTICE" && current.isChecked)) return;
    const prevArr = Array.isArray(current.answer) ? (current.answer as number[]) : [];
    const nextArr = prevArr.includes(optionIndex)
      ? prevArr.filter((i) => i !== optionIndex)
      : [...prevArr, optionIndex].sort((a, b) => a - b);
    const paletteStatus = computePalette("MSQ", nextArr, current.markedForReview);
    const updated = { ...current, answer: nextArr, paletteStatus };
    setItems((prev) => prev.map((it, i) => (i === currentIndex ? updated : it)));
    syncAnswerToServer(updated, { answer: nextArr, paletteStatus });
  }

  function handleNatChange(val: string) {
    if (!current || (mode === "PRACTICE" && current.isChecked)) return;
    const paletteStatus = computePalette("NAT", val, current.markedForReview);
    setItems((prev) =>
      prev.map((it, i) => (i === currentIndex ? { ...it, answer: val, paletteStatus } : it))
    );
  }

  function handleCheckAnswer() {
    if (!current || mode !== "PRACTICE" || current.isChecked) return;
    syncAnswerToServer(current, {
      answer: current.answer,
      checkNow: true,
    });
  }

  function handleClearAnswer() {
    if (!current || (mode === "PRACTICE" && current.isChecked)) return;
    const cleared = current.question.type === "MSQ" ? [] : current.question.type === "NAT" ? "" : null;
    const paletteStatus = computePalette(current.question.type, cleared, current.markedForReview);
    const updated = { ...current, answer: cleared, paletteStatus };
    setItems((prev) => prev.map((it, i) => (i === currentIndex ? updated : it)));
    syncAnswerToServer(updated, { answer: cleared, paletteStatus });
  }

  function handleToggleMark() {
    if (!current) return;
    const nextMarked = !current.markedForReview;
    const paletteStatus = computePalette(current.question.type, current.answer, nextMarked);
    const updated = { ...current, markedForReview: nextMarked, paletteStatus };
    setItems((prev) => prev.map((it, i) => (i === currentIndex ? updated : it)));
    syncAnswerToServer(updated, { markedForReview: nextMarked, paletteStatus });
  }

  function handleSaveAndNext() {
    if (!current) return;
    syncAnswerToServer(current);
    if (currentIndex < items.length - 1) {
      handleNavigate(currentIndex + 1);
    } else {
      setSubmitOpen(true);
    }
  }

  async function handleToggleBookmark() {
    if (!current) return;
    const res = await fetch("/api/bookmarks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ questionId: current.questionId }),
    });
    if (res.ok) {
      const data = await res.json();
      setItems((prev) =>
        prev.map((it, i) => (i === currentIndex ? { ...it, bookmarked: data.bookmarked } : it))
      );
    }
  }

  function handleModeSwitch(next: "PRACTICE" | "EXAM") {
    if (next === mode) return;
    setMode(next);
    if (current) {
      syncAnswerToServer(current, { nextMode: next });
    }
  }

  // Keyboard shortcuts
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (submitOpen) return;
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT";
      if (isInput) return;

      if (e.key === "ArrowRight") {
        handleNavigate(currentIndexRef.current + 1);
      } else if (e.key === "ArrowLeft") {
        handleNavigate(currentIndexRef.current - 1);
      } else if (e.key.toLowerCase() === "m") {
        handleToggleMark();
      } else if (["1", "2", "3", "4"].includes(e.key)) {
        const idx = Number(e.key) - 1;
        const curr = itemsRef.current[currentIndexRef.current];
        if (curr && curr.question.type === "MCQ" && idx < curr.question.options.length) {
          handleSelectMcq(idx);
        }
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  if (!current) return null;

  const answeredCount = items.filter((i) => hasUserAnswer(i.question.type, i.answer)).length;
  const markedCount = items.filter((i) => i.markedForReview).length;
  const isLocked = mode === "PRACTICE" && current.isChecked;
  const showFeedback = mode === "PRACTICE" && current.isChecked;
  const lowTime = mode === "EXAM" && remainingSeconds <= 120;

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      {/* Sticky top exam bar */}
      <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-6">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-ink">{initialAttempt.title}</p>
            <div className="flex items-center gap-3 text-xs text-ink-muted">
              <span className="font-mono">
                {answeredCount}/{items.length} answered
              </span>
              {mode === "PRACTICE" && (
                <span className="font-mono font-semibold text-ink">
                  Score: {formatMarks(runningScore)} / {initialAttempt.totalMarks}
                </span>
              )}
              {saving && <span className="text-[11px] text-accent">Saving…</span>}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Mode toggle */}
            <div
              className="hidden rounded-lg border border-line bg-surface-muted p-0.5 sm:flex"
              role="group"
              aria-label="Test mode"
            >
              <button
                type="button"
                onClick={() => handleModeSwitch("PRACTICE")}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  mode === "PRACTICE"
                    ? "bg-surface text-accent shadow-xs"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                Practice
              </button>
              <button
                type="button"
                onClick={() => handleModeSwitch("EXAM")}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  mode === "EXAM"
                    ? "bg-surface text-accent shadow-xs"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                Exam
              </button>
            </div>

            {/* Timer (Exam Mode only — Practice Mode is untimed) */}
            {mode === "EXAM" ? (
              <div
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-sm font-semibold ${
                  lowTime
                    ? "border-rose-400 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                    : "border-line bg-surface-muted text-ink"
                }`}
                title="Time remaining"
              >
                <Clock className="h-4 w-4" />
                {formatDuration(remainingSeconds)}
              </div>
            ) : (
              <div
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface-muted px-2.5 py-1.5 text-xs font-medium text-ink-muted"
                title="Practice mode has no countdown timer"
              >
                <Sparkles className="h-3.5 w-3.5 text-accent" />
                Untimed
              </div>
            )}

            <ThemeToggle />

            <button
              type="button"
              onClick={() => setPaletteDrawerOpen(true)}
              aria-label="Open question palette"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-surface text-ink lg:hidden"
            >
              <Grid className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setSubmitOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-accent-hover sm:px-4 sm:text-sm"
            >
              <Send className="h-3.5 w-3.5" />
              Submit
            </button>
          </div>
        </div>
      </header>

      {/* Main layout */}
      <div className="mx-auto grid w-full max-w-7xl flex-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[1fr_280px]">
        {/* Question Card */}
        <section className="flex flex-col rounded-xl border border-line bg-surface shadow-xs">
          {/* Metadata Tags */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm font-semibold text-ink">
                Q{currentIndex + 1} of {items.length}
              </span>
              <span className="rounded-md bg-accent-soft px-2 py-0.5 font-mono text-xs font-semibold text-accent">
                {current.question.type}
              </span>
              <span className="rounded-md bg-emerald-50 px-2 py-0.5 font-mono text-xs font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                +{current.question.marks} {current.question.marks === 1 ? "mark" : "marks"}
              </span>
              <span className="rounded-md bg-surface-muted px-2 py-0.5 font-mono text-xs text-ink-muted">
                {formatNegativeRule(current.question.type, current.question.marks)}
              </span>
              <span className="rounded-md border border-line px-2 py-0.5 text-xs text-ink-muted">
                {current.question.source}
              </span>
            </div>

            <button
              type="button"
              onClick={handleToggleBookmark}
              aria-label={current.bookmarked ? "Remove bookmark" : "Bookmark question"}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition ${
                current.bookmarked
                  ? "border-amber-400 bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                  : "border-line text-ink-muted hover:bg-surface-muted"
              }`}
            >
              <Bookmark className={`h-3.5 w-3.5 ${current.bookmarked ? "fill-current" : ""}`} />
              {current.bookmarked ? "Saved" : "Save"}
            </button>
          </div>

          {/* Body & Inputs */}
          <div className="flex-1 space-y-6 p-5 sm:p-6">
            <div className="text-xs text-ink-muted">
              {current.question.subjectName} · {current.question.topicName}
            </div>

            <div
              className="question-prose"
              dangerouslySetInnerHTML={{ __html: current.question.bodyHtml }}
            />

            {/* MCQ */}
            {current.question.type === "MCQ" && (
              <div className="space-y-2.5" role="radiogroup" aria-label="Answer options">
                {current.question.options.map((opt, idx) => {
                  const selected = current.answer === idx;
                  const isCorrectOpt = showFeedback && current.question.correctAnswer === idx;
                  const isWrongSelected = showFeedback && selected && !isCorrectOpt;

                  let cardClass = "border-line bg-canvas hover:bg-surface-muted";
                  if (isCorrectOpt) {
                    cardClass =
                      "border-emerald-500 bg-emerald-50/80 dark:border-emerald-700 dark:bg-emerald-950/40";
                  } else if (isWrongSelected) {
                    cardClass =
                      "border-rose-500 bg-rose-50/80 dark:border-rose-700 dark:bg-rose-950/40";
                  } else if (selected) {
                    cardClass = "border-accent bg-accent-soft/70 ring-1 ring-accent";
                  }

                  return (
                    <label
                      key={idx}
                      className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3.5 transition ${cardClass} ${
                        isLocked ? "cursor-default" : ""
                      }`}
                    >
                      <input
                        type="radio"
                        name={`q-${current.questionId}`}
                        disabled={isLocked}
                        checked={selected}
                        onChange={() => handleSelectMcq(idx)}
                        className="mt-1 h-4 w-4 accent-accent"
                      />
                      <span className="font-mono text-sm font-semibold text-ink-muted">
                        ({opt.label || optionLabel(idx)})
                      </span>
                      <span
                        className="question-prose flex-1 text-sm"
                        dangerouslySetInnerHTML={{ __html: opt.textHtml }}
                      />
                    </label>
                  );
                })}
              </div>
            )}

            {/* MSQ */}
            {current.question.type === "MSQ" && (
              <div className="space-y-3">
                <p className="text-xs font-medium text-ink-muted">
                  Select <strong>all</strong> correct options (partial answers get 0 marks, no negative).
                </p>
                <div className="space-y-2.5" role="group" aria-label="Multiple select options">
                  {current.question.options.map((opt, idx) => {
                    const selectedArr = Array.isArray(current.answer)
                      ? (current.answer as number[])
                      : [];
                    const selected = selectedArr.includes(idx);
                    const correctArr =
                      showFeedback && Array.isArray(current.question.correctAnswer)
                        ? (current.question.correctAnswer as number[])
                        : [];
                    const isCorrectOpt = showFeedback && correctArr.includes(idx);
                    const isWrongSelected = showFeedback && selected && !isCorrectOpt;

                    let cardClass = "border-line bg-canvas hover:bg-surface-muted";
                    if (isCorrectOpt) {
                      cardClass =
                        "border-emerald-500 bg-emerald-50/80 dark:border-emerald-700 dark:bg-emerald-950/40";
                    } else if (isWrongSelected) {
                      cardClass =
                        "border-rose-500 bg-rose-50/80 dark:border-rose-700 dark:bg-rose-950/40";
                    } else if (selected) {
                      cardClass = "border-accent bg-accent-soft/70 ring-1 ring-accent";
                    }

                    return (
                      <label
                        key={idx}
                        className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3.5 transition ${cardClass} ${
                          isLocked ? "cursor-default" : ""
                        }`}
                      >
                        <input
                          type="checkbox"
                          disabled={isLocked}
                          checked={selected}
                          onChange={() => handleToggleMsq(idx)}
                          className="mt-1 h-4 w-4 accent-accent"
                        />
                        <span className="font-mono text-sm font-semibold text-ink-muted">
                          ({opt.label || optionLabel(idx)})
                        </span>
                        <span
                          className="question-prose flex-1 text-sm"
                          dangerouslySetInnerHTML={{ __html: opt.textHtml }}
                        />
                      </label>
                    );
                  })}
                </div>

                {mode === "PRACTICE" && !current.isChecked && (
                  <button
                    type="button"
                    disabled={!hasUserAnswer("MSQ", current.answer)}
                    onClick={handleCheckAnswer}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white transition hover:bg-accent-hover disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Check answer
                  </button>
                )}
              </div>
            )}

            {/* NAT */}
            {current.question.type === "NAT" && (
              <div className="space-y-3">
                <NatKeypad
                  value={current.answer === null || current.answer === undefined ? "" : String(current.answer)}
                  onChange={handleNatChange}
                  onSubmitEnter={mode === "PRACTICE" && !current.isChecked ? handleCheckAnswer : undefined}
                  disabled={isLocked}
                />

                {mode === "PRACTICE" && !current.isChecked && (
                  <button
                    type="button"
                    disabled={!hasUserAnswer("NAT", current.answer)}
                    onClick={handleCheckAnswer}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white transition hover:bg-accent-hover disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Check answer
                  </button>
                )}
              </div>
            )}

            {/* Instant Feedback (Practice Mode) */}
            {showFeedback && (
              <div
                className={`rounded-xl border p-4 ${
                  current.isCorrect
                    ? "border-emerald-300 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/35"
                    : "border-rose-300 bg-rose-50/70 dark:border-rose-800 dark:bg-rose-950/35"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold">
                    {current.isCorrect ? (
                      <>
                        <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                        <span className="text-emerald-800 dark:text-emerald-300">Correct!</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="h-5 w-5 text-rose-600 dark:text-rose-400" />
                        <span className="text-rose-800 dark:text-rose-300">Incorrect</span>
                      </>
                    )}
                  </div>
                  <span className="font-mono text-sm font-semibold text-ink">
                    Marks: {formatSignedMarks(current.marksAwarded)}
                  </span>
                </div>

                <p className="mt-2 text-sm text-ink">
                  <span className="text-ink-muted">Correct answer: </span>
                  <strong className="font-mono">
                    {formatAnswerDisplay(current.question.type, current.question.correctAnswer ?? null)}
                  </strong>
                </p>

                <div className="mt-3 border-t border-line/70 pt-3">
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-muted">
                    <Sparkles className="h-3.5 w-3.5 text-accent" />
                    Solution Explanation
                  </div>

                  {current.question.explanationHtml && current.question.explanationHtml.trim().length > 0 ? (
                    <div
                      className="question-prose text-sm"
                      dangerouslySetInnerHTML={{ __html: current.question.explanationHtml }}
                    />
                  ) : explainingIds[current.questionId] ? (
                    <div className="flex items-center gap-2 py-1 text-sm text-ink-muted">
                      <Loader2 className="h-4 w-4 animate-spin text-accent" />
                      Generating step-by-step solution...
                    </div>
                  ) : explainErrors[current.questionId] ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-rose-700 dark:text-rose-300">
                      <span>{explainErrors[current.questionId]}</span>
                      <button
                        type="button"
                        onClick={() => fetchExplanation(current.questionId, true)}
                        className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2.5 py-1 font-medium text-ink transition hover:bg-surface-muted"
                      >
                        <RefreshCw className="h-3 w-3" />
                        Retry explanation
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => fetchExplanation(current.questionId, true)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink transition hover:bg-surface-muted"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-accent" />
                      Explain solution
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-surface-muted/40 px-5 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={currentIndex === 0}
                onClick={() => handleNavigate(currentIndex - 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-medium text-ink transition hover:bg-surface-muted disabled:opacity-40 sm:text-sm"
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </button>

              <button
                type="button"
                onClick={handleToggleMark}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition sm:text-sm ${
                  current.markedForReview
                    ? "border-violet-500 bg-violet-50 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300"
                    : "border-line bg-surface text-ink hover:bg-surface-muted"
                }`}
              >
                <Flag className="h-3.5 w-3.5" />
                {current.markedForReview ? "Unmark" : "Mark for review"}
              </button>

              <button
                type="button"
                disabled={isLocked}
                onClick={handleClearAnswer}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-medium text-ink transition hover:bg-surface-muted disabled:opacity-40 sm:text-sm"
              >
                <Eraser className="h-3.5 w-3.5" />
                Clear answer
              </button>
            </div>

            <button
              type="button"
              onClick={handleSaveAndNext}
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-white transition hover:bg-accent-hover sm:text-sm"
            >
              {currentIndex < items.length - 1 ? "Save & Next" : "Finish & Submit"}
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </section>

        {/* Desktop Sidebar Palette */}
        <aside className="hidden lg:block">
          <div className="sticky top-20 space-y-4 rounded-xl border border-line bg-surface p-4 shadow-xs">
            <QuestionPalette
              items={items}
              currentIndex={currentIndex}
              onSelect={handleNavigate}
              showCorrectness={mode === "PRACTICE"}
            />
            <div className="border-t border-line pt-3 text-[11px] leading-relaxed text-ink-muted">
              Shortcuts: <kbd className="rounded border border-line px-1 font-mono">←</kbd>/<kbd className="rounded border border-line px-1 font-mono">→</kbd> nav,{" "}
              <kbd className="rounded border border-line px-1 font-mono">1–4</kbd> MCQ,{" "}
              <kbd className="rounded border border-line px-1 font-mono">M</kbd> mark.
            </div>
          </div>
        </aside>
      </div>

      {/* Mobile Palette Drawer */}
      {paletteDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40 lg:hidden">
          <div className="flex h-full w-72 flex-col bg-surface p-4 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-line pb-3">
              <span className="font-semibold text-ink">Questions</span>
              <button
                type="button"
                onClick={() => setPaletteDrawerOpen(false)}
                aria-label="Close palette"
                className="rounded-md p-1 text-ink-muted hover:bg-surface-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <QuestionPalette
              items={items}
              currentIndex={currentIndex}
              onSelect={handleNavigate}
              showCorrectness={mode === "PRACTICE"}
            />
            <div className="mt-auto border-t border-line pt-4">
              <p className="mb-2 text-xs font-medium text-ink-muted">Mode</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleModeSwitch("PRACTICE")}
                  className={`rounded-md border py-1.5 text-xs font-medium ${
                    mode === "PRACTICE" ? "border-accent bg-accent-soft text-accent" : "border-line"
                  }`}
                >
                  Practice
                </button>
                <button
                  type="button"
                  onClick={() => handleModeSwitch("EXAM")}
                  className={`rounded-md border py-1.5 text-xs font-medium ${
                    mode === "EXAM" ? "border-accent bg-accent-soft text-accent" : "border-line"
                  }`}
                >
                  Exam
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <SubmitModal
        open={submitOpen}
        totalQuestions={items.length}
        answeredCount={answeredCount}
        markedCount={markedCount}
        submitting={submitting}
        onCancel={() => setSubmitOpen(false)}
        onConfirm={() => handleSubmitTest(false)}
      />
    </div>
  );
}
