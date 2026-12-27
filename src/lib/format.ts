import type { CorrectAnswerValue, QuestionTypeValue, UserAnswerValue } from "./marking";

export function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");
  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function formatMinutesLabel(totalSeconds: number): string {
  const mins = totalSeconds / 60;
  if (Number.isInteger(mins)) return `${mins} min`;
  return `${mins.toFixed(1)} min`;
}

export function formatMarks(value: number): string {
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  if (Number.isInteger(rounded)) return `${rounded}`;
  return rounded.toFixed(2).replace(/\.?0+$/, "");
}

export function formatSignedMarks(value: number): string {
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  if (rounded > 0) return `+${formatMarks(rounded)}`;
  if (rounded === 0) return "0";
  return formatMarks(rounded);
}

export function formatNegativeRule(type: QuestionTypeValue, marks: number): string {
  if (type === "MCQ") {
    return `-${marks}/3`;
  }
  return "No negative";
}

export function optionLabel(index: number): string {
  return String.fromCharCode(65 + index);
}

export function formatAnswerDisplay(
  type: QuestionTypeValue,
  answer: CorrectAnswerValue | UserAnswerValue
): string {
  if (answer === null || answer === undefined) return "Not answered";

  if (type === "MCQ") {
    if (typeof answer === "number" && Number.isInteger(answer)) {
      return `Option ${optionLabel(answer)}`;
    }
    return "Not answered";
  }

  if (type === "MSQ") {
    if (Array.isArray(answer) && answer.length > 0) {
      const sorted = [...new Set(answer as number[])].sort((a, b) => a - b);
      return sorted.map((i) => optionLabel(i)).join(", ");
    }
    return "Not answered";
  }

  // NAT
  if (Array.isArray(answer) && answer.length === 2) {
    return `${answer[0]} to ${answer[1]}`;
  }
  if (typeof answer === "string") {
    return answer.trim() === "" ? "Not answered" : answer.trim();
  }
  if (typeof answer === "number") {
    return String(answer);
  }
  return "Not answered";
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
