"use client";

export type PaletteStatusValue =
  | "NOT_VISITED"
  | "NOT_ANSWERED"
  | "ANSWERED"
  | "MARKED_FOR_REVIEW"
  | "ANSWERED_AND_MARKED";

export interface PaletteItem {
  questionOrder: number;
  paletteStatus: PaletteStatusValue;
  isChecked?: boolean;
  isCorrect?: boolean | null;
}

interface QuestionPaletteProps {
  items: PaletteItem[];
  currentIndex: number;
  onSelect: (index: number) => void;
  showCorrectness?: boolean;
}

function getStatusClasses(item: PaletteItem, isCurrent: boolean, showCorrectness?: boolean): string {
  const ring = isCurrent ? "ring-2 ring-accent ring-offset-2 ring-offset-surface" : "";

  if (showCorrectness && item.isChecked) {
    if (item.isCorrect === true) {
      return `border-emerald-600 bg-emerald-600 text-white ${ring}`;
    }
    if (item.isCorrect === false) {
      return `border-rose-600 bg-rose-600 text-white ${ring}`;
    }
  }

  switch (item.paletteStatus) {
    case "ANSWERED":
      return `border-emerald-600 bg-emerald-600 text-white ${ring}`;
    case "NOT_ANSWERED":
      return `border-amber-600 bg-amber-500 text-white ${ring}`;
    case "MARKED_FOR_REVIEW":
      return `border-violet-600 bg-violet-600 text-white ${ring}`;
    case "ANSWERED_AND_MARKED":
      return `border-violet-600 bg-violet-600 text-white relative after:absolute after:-right-0.5 after:-top-0.5 after:h-2.5 after:w-2.5 after:rounded-full after:border after:border-white after:bg-emerald-400 ${ring}`;
    default:
      return `border-line bg-surface-muted text-ink ${ring}`;
  }
}

export function QuestionPalette({
  items,
  currentIndex,
  onSelect,
  showCorrectness,
}: QuestionPaletteProps) {
  const counts = {
    answered: items.filter((i) => i.paletteStatus === "ANSWERED").length,
    notAnswered: items.filter((i) => i.paletteStatus === "NOT_ANSWERED").length,
    notVisited: items.filter((i) => i.paletteStatus === "NOT_VISITED").length,
    marked: items.filter(
      (i) => i.paletteStatus === "MARKED_FOR_REVIEW" || i.paletteStatus === "ANSWERED_AND_MARKED"
    ).length,
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 text-xs text-ink-muted">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-emerald-600 font-mono text-[11px] font-semibold text-white">
            {counts.answered}
          </span>
          <span>Answered</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-amber-500 font-mono text-[11px] font-semibold text-white">
            {counts.notAnswered}
          </span>
          <span>Not answered</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex h-5 w-5 items-center justify-center rounded border border-line bg-surface-muted font-mono text-[11px] font-semibold text-ink">
            {counts.notVisited}
          </span>
          <span>Not visited</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-violet-600 font-mono text-[11px] font-semibold text-white">
            {counts.marked}
          </span>
          <span>Marked</span>
        </div>
      </div>

      <div className="border-t border-line pt-3">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">
          Question Palette
        </p>
        <div className="grid grid-cols-5 gap-2">
          {items.map((item, idx) => (
            <button
              key={item.questionOrder}
              type="button"
              onClick={() => onSelect(idx)}
              aria-label={`Go to question ${idx + 1}`}
              aria-current={idx === currentIndex ? "step" : undefined}
              className={`h-9 rounded-md border font-mono text-xs font-semibold transition hover:opacity-90 ${getStatusClasses(
                item,
                idx === currentIndex,
                showCorrectness
              )}`}
            >
              {idx + 1}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
