"use client";

import { Delete, Eraser } from "lucide-react";

interface NatKeypadProps {
  value: string;
  onChange: (next: string) => void;
  onSubmitEnter?: () => void;
  disabled?: boolean;
}

const KEYS = [
  ["7", "8", "9"],
  ["4", "5", "6"],
  ["1", "2", "3"],
  ["0", ".", "-"],
];

export function NatKeypad({ value, onChange, onSubmitEnter, disabled }: NatKeypadProps) {
  function appendKey(key: string) {
    if (disabled) return;
    if (key === "-") {
      if (value.startsWith("-")) onChange(value.slice(1));
      else onChange("-" + value);
      return;
    }
    if (key === ".") {
      if (value.includes(".")) return;
      onChange(value === "" || value === "-" ? `${value}0.` : `${value}.`);
      return;
    }
    onChange(value + key);
  }

  function handleBackspace() {
    if (disabled) return;
    onChange(value.slice(0, -1));
  }

  function handleClear() {
    if (disabled) return;
    onChange("");
  }

  return (
    <div className="max-w-xs space-y-3 rounded-xl border border-line bg-surface-muted/70 p-4">
      <label htmlFor="nat-input" className="block text-xs font-semibold uppercase tracking-wide text-ink-muted">
        Numerical Answer
      </label>
      <input
        id="nat-input"
        type="text"
        inputMode="decimal"
        disabled={disabled}
        value={value}
        onChange={(e) => {
          const v = e.target.value;
          if (/^-?\d*\.?\d*$/.test(v)) {
            onChange(v);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && onSubmitEnter) {
            e.preventDefault();
            onSubmitEnter();
          }
        }}
        placeholder="Enter number (e.g. 42 or 3.14)"
        className="w-full rounded-lg border border-line bg-surface px-3 py-2.5 font-mono text-lg font-medium text-ink focus:border-accent disabled:cursor-not-allowed disabled:opacity-65"
      />

      <div className="grid grid-cols-3 gap-2" role="group" aria-label="On-screen numeric keypad">
        {KEYS.flat().map((k) => (
          <button
            key={k}
            type="button"
            disabled={disabled}
            onClick={() => appendKey(k)}
            className="rounded-lg border border-line bg-surface py-2.5 font-mono text-base font-semibold text-ink shadow-xs transition hover:bg-accent-soft hover:text-accent active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {k}
          </button>
        ))}
        <button
          type="button"
          disabled={disabled}
          onClick={handleBackspace}
          className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg border border-line bg-surface py-2 text-xs font-semibold text-ink transition hover:bg-surface-muted disabled:opacity-50"
        >
          <Delete className="h-4 w-4" />
          Backspace
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={handleClear}
          className="inline-flex items-center justify-center gap-1 rounded-lg border border-line bg-surface py-2 text-xs font-semibold text-ink transition hover:bg-surface-muted disabled:opacity-50"
        >
          <Eraser className="h-3.5 w-3.5" />
          Clear
        </button>
      </div>
      <p className="text-[11px] text-ink-muted">
        Type or use the keypad above. Press <kbd className="rounded border border-line bg-surface px-1 font-mono">Enter</kbd> in Practice mode to check.
      </p>
    </div>
  );
}
