import { z } from "zod";
import { answersMatch, type CorrectAnswerValue, type QuestionTypeValue } from "./marking";

export const questionOptionSchema = z.object({
  label: z.string().trim().max(10).optional(),
  textHtml: z.string().min(1),
});

export const natCorrectAnswerSchema = z.union([
  z.number().finite(),
  z.tuple([z.number().finite(), z.number().finite()]),
]);

export const correctAnswerSchema = z.union([
  z.number().finite(),
  z.array(z.number().finite()),
  z.null(),
]);

export const confidenceLevelSchema = z.enum(["HIGH", "MEDIUM", "LOW"]);

export const extractedQuestionSchema = z.object({
  subjectName: z.string().trim().min(1).default("General Computer Science"),
  topicName: z.string().trim().min(1).default("Miscellaneous"),
  source: z.string().trim().min(1).default("Imported"),
  year: z.number().int().min(1990).max(2100).nullable().optional(),
  marks: z.union([z.literal(1), z.literal(2)]).default(1),
  type: z.enum(["MCQ", "MSQ", "NAT"]),
  bodyHtml: z.string().min(1),
  options: z.array(questionOptionSchema).default([]),
  correctAnswer: correctAnswerSchema.nullable().default(null),
  explanationHtml: z.string().default(""),
  confidence: confidenceLevelSchema.default("MEDIUM"),
  originalExcerpt: z.string().default(""),
  originalPage: z.number().int().min(1).nullable().optional(),
  hasImageOrDiagram: z.boolean().default(false),
});

export const skippedItemSchema = z.object({
  reference: z.string().trim().min(1),
  reason: z.string().trim().min(1),
  excerpt: z.string().default(""),
});

export const geminiImportPayloadSchema = z.object({
  questions: z.array(extractedQuestionSchema).default([]),
  skipped: z.array(skippedItemSchema).default([]),
});

export type ExtractedQuestion = z.infer<typeof extractedQuestionSchema>;
export type SkippedItemInput = z.infer<typeof skippedItemSchema>;
export type GeminiImportPayload = z.infer<typeof geminiImportPayloadSchema>;

/**
 * Normalizes and validates a question's correctAnswer strictly against its type & options length.
 * Returns normalized answer (or null if invalid/missing) plus any validation flags.
 */
export function normalizeExtractedQuestion(raw: ExtractedQuestion): {
  correctAnswer: CorrectAnswerValue;
  flags: string[];
  normalizedOptions: Array<{ label: string; textHtml: string }>;
} {
  const flags: string[] = [];

  const normalizedOptions =
    raw.type === "NAT"
      ? []
      : raw.options.map((opt, idx) => ({
          label: opt.label?.trim() || String.fromCharCode(65 + idx),
          textHtml: opt.textHtml.trim(),
        }));

  let correctAnswer: CorrectAnswerValue = null;

  if (raw.correctAnswer === null || raw.correctAnswer === undefined) {
    flags.push("MISSING_KEY");
  } else if (raw.type === "MCQ") {
    if (
      typeof raw.correctAnswer === "number" &&
      Number.isInteger(raw.correctAnswer) &&
      raw.correctAnswer >= 0 &&
      (normalizedOptions.length === 0 || raw.correctAnswer < normalizedOptions.length)
    ) {
      correctAnswer = raw.correctAnswer;
    } else {
      flags.push("MISSING_KEY");
      flags.push("INVALID_ANSWER_KEY");
    }
  } else if (raw.type === "MSQ") {
    if (Array.isArray(raw.correctAnswer)) {
      const valid = [...new Set(raw.correctAnswer)]
        .filter(
          (i) =>
            Number.isInteger(i) &&
            i >= 0 &&
            (normalizedOptions.length === 0 || i < normalizedOptions.length)
        )
        .sort((a, b) => a - b);
      if (valid.length > 0) {
        correctAnswer = valid;
      } else {
        flags.push("MISSING_KEY");
        flags.push("INVALID_ANSWER_KEY");
      }
    } else {
      flags.push("MISSING_KEY");
      flags.push("INVALID_ANSWER_KEY");
    }
  } else if (raw.type === "NAT") {
    if (typeof raw.correctAnswer === "number" && Number.isFinite(raw.correctAnswer)) {
      correctAnswer = raw.correctAnswer;
    } else if (
      Array.isArray(raw.correctAnswer) &&
      raw.correctAnswer.length === 2 &&
      Number.isFinite(raw.correctAnswer[0]) &&
      Number.isFinite(raw.correctAnswer[1])
    ) {
      const low = Math.min(raw.correctAnswer[0], raw.correctAnswer[1]);
      const high = Math.max(raw.correctAnswer[0], raw.correctAnswer[1]);
      correctAnswer = [low, high];
    } else {
      flags.push("MISSING_KEY");
      flags.push("INVALID_ANSWER_KEY");
    }
  }

  if (raw.confidence === "LOW") {
    flags.push("LOW_CONFIDENCE");
  }

  if (raw.hasImageOrDiagram) {
    flags.push("HAS_IMAGE");
  }

  if (raw.type !== "NAT" && normalizedOptions.length < 2) {
    flags.push("MISSING_OPTIONS");
  }

  return {
    correctAnswer,
    flags: [...new Set(flags)],
    normalizedOptions,
  };
}

/**
 * Compares the extracted answer key with Gemini's independently recomputed answer
 * and appends ANSWER_MISMATCH if they disagree.
 */
export function applyRecomputedCheck(
  type: QuestionTypeValue,
  extractedAnswer: CorrectAnswerValue,
  recomputedAnswer: CorrectAnswerValue,
  existingFlags: string[]
): string[] {
  const next = new Set(existingFlags);
  if (extractedAnswer !== null && recomputedAnswer !== null) {
    if (!answersMatch(type, extractedAnswer, recomputedAnswer)) {
      next.add("ANSWER_MISMATCH");
    }
  }
  return Array.from(next);
}

/**
 * Validates and parses JSON output returned from Gemini for imports.
 */
export function parseGeminiImportJson(rawText: string): GeminiImportPayload {
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
  const parsed = JSON.parse(cleaned);
  return geminiImportPayloadSchema.parse(parsed);
}
