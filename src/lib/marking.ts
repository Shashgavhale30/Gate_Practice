export type QuestionTypeValue = "MCQ" | "MSQ" | "NAT";

export type CorrectAnswerValue = number | number[] | [number, number] | null;
export type UserAnswerValue = number | number[] | string | null;

export interface MarkableQuestion {
  type: QuestionTypeValue;
  marks: number;
  correctAnswer: CorrectAnswerValue;
}

export interface MarkResult {
  attempted: boolean;
  isCorrect: boolean | null;
  marksAwarded: number;
}

export const NAT_DEFAULT_TOLERANCE = 1e-6;
export const MINUTES_PER_MARK = 1.8;

/**
 * Exact GATE time allocation: 1.8 minutes per mark, returned in whole seconds.
 * Example: 10 marks -> 18 minutes -> 1080 seconds.
 */
export function computeTimeLimitSeconds(totalMarks: number): number {
  if (!Number.isFinite(totalMarks) || totalMarks <= 0) return 0;
  return Math.round(totalMarks * MINUTES_PER_MARK * 60);
}

/**
 * Returns the penalty (as a positive number) for an incorrect answer.
 * GATE: MCQ wrong incurs marks / 3; MSQ and NAT have zero negative marking.
 */
export function getNegativePenalty(type: QuestionTypeValue, marks: number): number {
  if (type === "MCQ") {
    return marks / 3;
  }
  return 0;
}

/**
 * Parses a numeric NAT answer from number or string input.
 * Returns null for empty, whitespace-only, or non-finite values.
 */
export function parseNatNumber(value: UserAnswerValue): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed === "" || trimmed === "-" || trimmed === "." || trimmed === "-.") {
      return null;
    }
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/**
 * Returns true if the user provided a meaningful (non-empty) answer for the question type.
 */
export function hasUserAnswer(type: QuestionTypeValue, answer: UserAnswerValue): boolean {
  if (answer === null || answer === undefined) return false;
  if (type === "MCQ") {
    return typeof answer === "number" && Number.isInteger(answer) && answer >= 0;
  }
  if (type === "MSQ") {
    return Array.isArray(answer) && answer.length > 0;
  }
  if (type === "NAT") {
    return parseNatNumber(answer) !== null;
  }
  return false;
}

/**
 * Deduplicates and numerically sorts integer option indices.
 */
export function normalizeIndexSet(indices: number[]): number[] {
  const unique = new Set<number>();
  for (const idx of indices) {
    if (typeof idx === "number" && Number.isInteger(idx) && idx >= 0) {
      unique.add(idx);
    }
  }
  return Array.from(unique).sort((a, b) => a - b);
}

/**
 * Evaluates a single question using exact GATE CSE marking rules:
 * - Unanswered: 0 marks, attempted=false, isCorrect=null
 * - MCQ: +marks if exact index match, -marks/3 otherwise
 * - MSQ: +marks only if selected set equals correct set; 0 otherwise (no partial, no negative)
 * - NAT: +marks if within tolerance of exact key or within inclusive [low, high] range; 0 otherwise
 */
export function evaluateAnswer(
  question: MarkableQuestion,
  userAnswer: UserAnswerValue,
  tolerance: number = NAT_DEFAULT_TOLERANCE
): MarkResult {
  if (!hasUserAnswer(question.type, userAnswer)) {
    return {
      attempted: false,
      isCorrect: null,
      marksAwarded: 0,
    };
  }

  // If the question has no answer key yet (e.g. unreviewed draft), do not penalize.
  if (question.correctAnswer === null || question.correctAnswer === undefined) {
    return {
      attempted: true,
      isCorrect: null,
      marksAwarded: 0,
    };
  }

  if (question.type === "MCQ") {
    const expected = question.correctAnswer;
    if (typeof expected !== "number" || !Number.isInteger(expected)) {
      return { attempted: true, isCorrect: null, marksAwarded: 0 };
    }
    const isCorrect = userAnswer === expected;
    return {
      attempted: true,
      isCorrect,
      marksAwarded: isCorrect ? question.marks : -(question.marks / 3),
    };
  }

  if (question.type === "MSQ") {
    const expectedRaw = question.correctAnswer;
    if (!Array.isArray(expectedRaw) || !Array.isArray(userAnswer)) {
      return { attempted: true, isCorrect: false, marksAwarded: 0 };
    }
    const expected = normalizeIndexSet(expectedRaw as number[]);
    const actual = normalizeIndexSet(userAnswer);
    const isCorrect =
      expected.length > 0 &&
      expected.length === actual.length &&
      expected.every((val, i) => val === actual[i]);
    return {
      attempted: true,
      isCorrect,
      marksAwarded: isCorrect ? question.marks : 0,
    };
  }

  // NAT
  const numeric = parseNatNumber(userAnswer);
  if (numeric === null) {
    return { attempted: false, isCorrect: null, marksAwarded: 0 };
  }

  const key = question.correctAnswer;
  if (typeof key === "number" && Number.isFinite(key)) {
    const isCorrect = Math.abs(numeric - key) <= tolerance;
    return {
      attempted: true,
      isCorrect,
      marksAwarded: isCorrect ? question.marks : 0,
    };
  }

  if (
    Array.isArray(key) &&
    key.length === 2 &&
    typeof key[0] === "number" &&
    typeof key[1] === "number" &&
    Number.isFinite(key[0]) &&
    Number.isFinite(key[1])
  ) {
    const low = Math.min(key[0], key[1]);
    const high = Math.max(key[0], key[1]);
    const isCorrect = numeric >= low - tolerance && numeric <= high + tolerance;
    return {
      attempted: true,
      isCorrect,
      marksAwarded: isCorrect ? question.marks : 0,
    };
  }

  return { attempted: true, isCorrect: null, marksAwarded: 0 };
}

/**
 * Checks whether two answer keys agree semantically (used to flag Gemini re-computed mismatches).
 */
export function answersMatch(
  type: QuestionTypeValue,
  keyA: CorrectAnswerValue,
  keyB: CorrectAnswerValue,
  tolerance: number = 1e-3
): boolean {
  if (keyA === null || keyB === null) return false;

  if (type === "MCQ") {
    return typeof keyA === "number" && typeof keyB === "number" && keyA === keyB;
  }

  if (type === "MSQ") {
    if (!Array.isArray(keyA) || !Array.isArray(keyB)) return false;
    const normA = normalizeIndexSet(keyA as number[]);
    const normB = normalizeIndexSet(keyB as number[]);
    return (
      normA.length > 0 &&
      normA.length === normB.length &&
      normA.every((val, i) => val === normB[i])
    );
  }

  // NAT: compare scalar/range against scalar/range
  const toRange = (val: CorrectAnswerValue): [number, number] | null => {
    if (typeof val === "number" && Number.isFinite(val)) return [val, val];
    if (
      Array.isArray(val) &&
      val.length === 2 &&
      typeof val[0] === "number" &&
      typeof val[1] === "number"
    ) {
      return [Math.min(val[0], val[1]), Math.max(val[0], val[1])];
    }
    return null;
  };

  const rA = toRange(keyA);
  const rB = toRange(keyB);
  if (!rA || !rB) return false;
  // Ranges match if they overlap (e.g. key=[2.4, 2.6], recomputed=2.5)
  return rA[0] - tolerance <= rB[1] && rB[0] - tolerance <= rA[1];
}

export interface AttemptSummary {
  score: number;
  totalMarks: number;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  accuracy: number;
}

/**
 * Computes full-precision sum and rounds displayed score to 2 decimal places.
 */
export function roundMarks(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function summarizeAttempt(
  items: Array<{ question: MarkableQuestion; userAnswer: UserAnswerValue }>
): AttemptSummary {
  let rawScore = 0;
  let totalMarks = 0;
  let correctCount = 0;
  let wrongCount = 0;
  let unansweredCount = 0;

  for (const item of items) {
    totalMarks += item.question.marks;
    const res = evaluateAnswer(item.question, item.userAnswer);
    rawScore += res.marksAwarded;
    if (!res.attempted) {
      unansweredCount += 1;
    } else if (res.isCorrect === true) {
      correctCount += 1;
    } else if (res.isCorrect === false) {
      wrongCount += 1;
    }
  }

  const gradedAttempted = correctCount + wrongCount;
  const accuracy =
    gradedAttempted > 0
      ? Math.round(((correctCount / gradedAttempted) * 100 + Number.EPSILON) * 10) / 10
      : 0;

  return {
    score: roundMarks(rawScore),
    totalMarks,
    correctCount,
    wrongCount,
    unansweredCount,
    accuracy,
  };
}
