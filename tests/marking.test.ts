import { describe, it, expect } from "vitest";
import {
  answersMatch,
  computeTimeLimitSeconds,
  evaluateAnswer,
  getNegativePenalty,
  summarizeAttempt,
} from "../src/lib/marking";

describe("GATE time & negative marking rules", () => {
  it("computes 1.8 minutes per mark in seconds", () => {
    expect(computeTimeLimitSeconds(1)).toBe(108);
    expect(computeTimeLimitSeconds(10)).toBe(1080); // 18 min
    expect(computeTimeLimitSeconds(100)).toBe(10800); // 180 min (real GATE)
    expect(computeTimeLimitSeconds(0)).toBe(0);
  });

  it("computes negative marking accurately by type", () => {
    expect(getNegativePenalty("MCQ", 1)).toBeCloseTo(1 / 3, 6);
    expect(getNegativePenalty("MCQ", 2)).toBeCloseTo(2 / 3, 6);
    expect(getNegativePenalty("MSQ", 2)).toBe(0);
    expect(getNegativePenalty("NAT", 2)).toBe(0);
  });
});

describe("MCQ evaluation", () => {
  it("awards +1 for correct 1-mark MCQ", () => {
    const res = evaluateAnswer({ type: "MCQ", marks: 1, correctAnswer: 2 }, 2);
    expect(res).toEqual({ attempted: true, isCorrect: true, marksAwarded: 1 });
  });

  it("deducts -1/3 for wrong 1-mark MCQ", () => {
    const res = evaluateAnswer({ type: "MCQ", marks: 1, correctAnswer: 2 }, 0);
    expect(res.attempted).toBe(true);
    expect(res.isCorrect).toBe(false);
    expect(res.marksAwarded).toBeCloseTo(-1 / 3, 6);
  });

  it("awards +2 for correct 2-mark MCQ", () => {
    const res = evaluateAnswer({ type: "MCQ", marks: 2, correctAnswer: 3 }, 3);
    expect(res).toEqual({ attempted: true, isCorrect: true, marksAwarded: 2 });
  });

  it("deducts -2/3 for wrong 2-mark MCQ", () => {
    const res = evaluateAnswer({ type: "MCQ", marks: 2, correctAnswer: 3 }, 1);
    expect(res.attempted).toBe(true);
    expect(res.isCorrect).toBe(false);
    expect(res.marksAwarded).toBeCloseTo(-2 / 3, 6);
  });

  it("awards 0 for unanswered MCQ", () => {
    expect(evaluateAnswer({ type: "MCQ", marks: 2, correctAnswer: 1 }, null)).toEqual({
      attempted: false,
      isCorrect: null,
      marksAwarded: 0,
    });
  });
});

describe("MSQ evaluation", () => {
  const q2 = { type: "MSQ" as const, marks: 2, correctAnswer: [0, 2] };

  it("awards full marks for exact set match regardless of order or duplicates", () => {
    expect(evaluateAnswer(q2, [2, 0])).toEqual({
      attempted: true,
      isCorrect: true,
      marksAwarded: 2,
    });
    expect(evaluateAnswer(q2, [0, 2, 2])).toEqual({
      attempted: true,
      isCorrect: true,
      marksAwarded: 2,
    });
  });

  it("awards 0 (no partial, no negative) for subset or superset", () => {
    expect(evaluateAnswer(q2, [0])).toEqual({
      attempted: true,
      isCorrect: false,
      marksAwarded: 0,
    });
    expect(evaluateAnswer(q2, [0, 1, 2])).toEqual({
      attempted: true,
      isCorrect: false,
      marksAwarded: 0,
    });
  });

  it("treats empty array as unanswered", () => {
    expect(evaluateAnswer(q2, [])).toEqual({
      attempted: false,
      isCorrect: null,
      marksAwarded: 0,
    });
  });
});

describe("NAT evaluation", () => {
  it("matches exact scalar values and string numeric inputs", () => {
    const q = { type: "NAT" as const, marks: 2, correctAnswer: 42.5 };
    expect(evaluateAnswer(q, 42.5)).toEqual({
      attempted: true,
      isCorrect: true,
      marksAwarded: 2,
    });
    expect(evaluateAnswer(q, "42.50")).toEqual({
      attempted: true,
      isCorrect: true,
      marksAwarded: 2,
    });
    expect(evaluateAnswer(q, "-42.5")).toEqual({
      attempted: true,
      isCorrect: false,
      marksAwarded: 0,
    });
  });

  it("handles negative NAT values", () => {
    const q = { type: "NAT" as const, marks: 1, correctAnswer: -3.25 };
    expect(evaluateAnswer(q, "-3.25").isCorrect).toBe(true);
    expect(evaluateAnswer(q, "3.25").marksAwarded).toBe(0);
  });

  it("handles inclusive [low, high] NAT ranges (including reversed bounds)", () => {
    const q = { type: "NAT" as const, marks: 2, correctAnswer: [2.4, 2.6] as [number, number] };
    expect(evaluateAnswer(q, 2.4).isCorrect).toBe(true);
    expect(evaluateAnswer(q, 2.55).isCorrect).toBe(true);
    expect(evaluateAnswer(q, 2.6).isCorrect).toBe(true);
    expect(evaluateAnswer(q, 2.39).isCorrect).toBe(false);
    expect(evaluateAnswer(q, 2.61).marksAwarded).toBe(0);

    const reversed = { type: "NAT" as const, marks: 2, correctAnswer: [10, 8] as [number, number] };
    expect(evaluateAnswer(reversed, 9).isCorrect).toBe(true);
  });

  it("treats blank or incomplete strings as unanswered", () => {
    const q = { type: "NAT" as const, marks: 1, correctAnswer: 5 };
    expect(evaluateAnswer(q, "").attempted).toBe(false);
    expect(evaluateAnswer(q, "-").attempted).toBe(false);
    expect(evaluateAnswer(q, "   ").attempted).toBe(false);
  });
});

describe("summarizeAttempt & answersMatch", () => {
  it("keeps full precision while summing -1/3 and -2/3 penalties", () => {
    const summary = summarizeAttempt([
      { question: { type: "MCQ", marks: 1, correctAnswer: 0 }, userAnswer: 1 }, // -1/3
      { question: { type: "MCQ", marks: 2, correctAnswer: 0 }, userAnswer: 1 }, // -2/3
      { question: { type: "NAT", marks: 2, correctAnswer: [4, 5] }, userAnswer: 4.5 }, // +2
      { question: { type: "MSQ", marks: 2, correctAnswer: [1, 3] }, userAnswer: null }, // 0
    ]);
    // -1/3 - 2/3 + 2 = 1.00 exact!
    expect(summary.score).toBe(1);
    expect(summary.totalMarks).toBe(7);
    expect(summary.correctCount).toBe(1);
    expect(summary.wrongCount).toBe(2);
    expect(summary.unansweredCount).toBe(1);
    expect(summary.accuracy).toBeCloseTo(33.3, 1);
  });

  it("detects agreement and mismatch between extracted and recomputed keys", () => {
    expect(answersMatch("MCQ", 1, 1)).toBe(true);
    expect(answersMatch("MCQ", 1, 2)).toBe(false);
    expect(answersMatch("MSQ", [2, 0], [0, 2])).toBe(true);
    expect(answersMatch("MSQ", [0, 2], [0])).toBe(false);
    expect(answersMatch("NAT", [2.4, 2.6], 2.5)).toBe(true);
    expect(answersMatch("NAT", [2.4, 2.6], 3.1)).toBe(false);
  });
});
