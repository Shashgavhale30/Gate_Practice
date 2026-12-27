import { GoogleGenAI, Type, type Schema } from "@google/genai";
import {
  parseGeminiImportJson,
  type GeminiImportPayload,
  type ExtractedQuestion,
} from "./import-schema";
import { sanitizeQuestionHtml } from "./html-sanitize";
import type { CorrectAnswerValue } from "./marking";

const DEFAULT_MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.trim() === "") {
    throw new Error(
      "GEMINI_API_KEY is not configured. Add it to your .env file to run PDF/URL extraction."
    );
  }
  return new GoogleGenAI({ apiKey });
}

const IMPORT_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    questions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          subjectName: { type: Type.STRING },
          topicName: { type: Type.STRING },
          source: { type: Type.STRING },
          year: { type: Type.INTEGER, nullable: true },
          marks: { type: Type.INTEGER },
          type: { type: Type.STRING, enum: ["MCQ", "MSQ", "NAT"] },
          bodyHtml: { type: Type.STRING },
          options: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                label: { type: Type.STRING },
                textHtml: { type: Type.STRING },
              },
              required: ["textHtml"],
            },
          },
          correctAnswer: {
            type: Type.STRING,
            nullable: true,
            description:
              "JSON-encoded answer: for MCQ an integer 0-based index like '1'; for MSQ a JSON array of 0-based indices like '[0,2]'; for NAT a number like '42' or range '[1.5,2.5]'; or null if missing.",
          },
          explanationHtml: { type: Type.STRING },
          confidence: { type: Type.STRING, enum: ["HIGH", "MEDIUM", "LOW"] },
          originalExcerpt: { type: Type.STRING },
          originalPage: { type: Type.INTEGER, nullable: true },
          hasImageOrDiagram: { type: Type.BOOLEAN },
        },
        required: [
          "subjectName",
          "topicName",
          "source",
          "marks",
          "type",
          "bodyHtml",
          "options",
          "explanationHtml",
          "confidence",
          "originalExcerpt",
          "hasImageOrDiagram",
        ],
      },
    },
    skipped: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          reference: { type: Type.STRING },
          reason: { type: Type.STRING },
          excerpt: { type: Type.STRING },
        },
        required: ["reference", "reason", "excerpt"],
      },
    },
  },
  required: ["questions", "skipped"],
};

const RECOMPUTE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    answers: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          index: { type: Type.INTEGER },
          recomputedAnswer: {
            type: Type.STRING,
            nullable: true,
            description:
              "JSON-encoded independent answer: MCQ index e.g. '2', MSQ array e.g. '[0,3]', NAT number '5' or range '[4.9,5.1]', or null if uncertain.",
          },
        },
        required: ["index", "recomputedAnswer"],
      },
    },
  },
  required: ["answers"],
};

const EXTRACTION_SYSTEM_PROMPT = `You are a careful GATE CSE exam question extractor.
Extract every objectively gradable question (MCQ, MSQ, or NAT) from the provided document/webpage.
Rules:
1. Keep the ORIGINAL wording faithfully — do not paraphrase or simplify.
2. Convert tables into real HTML <table><thead><tbody><tr><th><td> markup inside bodyHtml.
3. Wrap code snippets, pseudocode, SQL, and formatted memory layouts inside <pre><code>...</code></pre>.
4. For MCQ: options array with 0-based index order; correctAnswer is JSON string of a single integer (e.g. "0" for A, "1" for B).
5. For MSQ: options array with 0-based index order; correctAnswer is JSON string of an array of integers (e.g. "[0,2]").
6. For NAT: options must be []; correctAnswer is JSON string of a number (e.g. "12.5") or inclusive range (e.g. "[2.4,2.6]").
7. Match each question to the answer key in the same document. If the answer key is missing or ambiguous, set correctAnswer to null and confidence to "LOW".
8. Skip questions that cannot be graded objectively (drawing, ER diagrams to draw, proofs, long descriptive answers, subjective essays) and list every skipped question inside "skipped" with reference, reason, and short excerpt.
9. Set marks to 1 or 2 (default 1 if unspecified). Identify subjectName (e.g. "Operating Systems", "DBMS", "Algorithms", "Computer Networks", etc.) and topicName.
10. Set hasImageOrDiagram to true if the question relies on a figure/diagram/circuit/tree that was not fully represented in text/table.
11. Include originalExcerpt containing the raw plain-text snippet of the question from the source for side-by-side human review.
12. Provide a concise explanationHtml only if a solution is included in the source or can be explained clearly.`;

function decodeJsonAnswerString(raw: unknown): CorrectAnswerValue {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  if (Array.isArray(raw)) return raw as number[];
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed || trimmed.toLowerCase() === "null") return null;
    try {
      const parsed = JSON.parse(trimmed);
      if (typeof parsed === "number" && Number.isFinite(parsed)) return parsed;
      if (
        Array.isArray(parsed) &&
        parsed.every((v) => typeof v === "number" && Number.isFinite(v))
      ) {
        return parsed;
      }
      return null;
    } catch {
      const num = Number(trimmed);
      return Number.isFinite(num) ? num : null;
    }
  }
  return null;
}

function normalizeRawGeminiObject(text: string): string {
  const cleaned = text
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
  const obj = JSON.parse(cleaned);
  if (Array.isArray(obj?.questions)) {
    obj.questions = obj.questions.map((q: Record<string, unknown>) => ({
      ...q,
      marks: q.marks === 2 ? 2 : 1,
      correctAnswer: decodeJsonAnswerString(q.correctAnswer),
      year: typeof q.year === "number" ? q.year : null,
      originalPage: typeof q.originalPage === "number" ? q.originalPage : null,
    }));
  }
  return JSON.stringify(obj);
}

export async function extractQuestionsFromPdfBuffer(params: {
  pdfBuffer: Buffer;
  filename: string;
  extractedTextFallback?: string;
}): Promise<GeminiImportPayload> {
  const ai = getClient();
  const base64Pdf = params.pdfBuffer.toString("base64");

  const userPrompt = `Source filename: ${params.filename}
Extract all GATE-style MCQ, MSQ, and NAT questions along with their matched answer key.
Use the source name "${params.filename.replace(/\.pdf$/i, "")}" unless the paper itself specifies a better GATE source (e.g. "GATE CSE 2024 Set 1").`;

  const response = await ai.models.generateContent({
    model: DEFAULT_MODEL,
    contents: [
      {
        role: "user",
        parts: [
          {
            inlineData: {
              mimeType: "application/pdf",
              data: base64Pdf,
            },
          },
          { text: userPrompt },
        ],
      },
    ],
    config: {
      systemInstruction: EXTRACTION_SYSTEM_PROMPT,
      responseMimeType: "application/json",
      responseSchema: IMPORT_RESPONSE_SCHEMA,
      temperature: 0.1,
    },
  });

  const text = response.text;
  if (!text) {
    throw new Error("Gemini returned an empty response while extracting the PDF.");
  }

  return parseGeminiImportJson(normalizeRawGeminiObject(text));
}

export async function extractQuestionsFromWebContent(params: {
  url: string;
  title: string;
  htmlSnippet: string;
  text: string;
}): Promise<GeminiImportPayload> {
  const ai = getClient();

  const prompt = `Source URL: ${params.url}
Page Title: ${params.title}
Extract every objectively gradable GATE CSE question from the HTML below.
Keep tables as HTML <table> and code as <pre><code>.

--- PAGE HTML ---
${params.htmlSnippet.slice(0, 90000)}`;

  const response = await ai.models.generateContent({
    model: DEFAULT_MODEL,
    contents: prompt,
    config: {
      systemInstruction: EXTRACTION_SYSTEM_PROMPT,
      responseMimeType: "application/json",
      responseSchema: IMPORT_RESPONSE_SCHEMA,
      temperature: 0.1,
    },
  });

  const text = response.text;
  if (!text) {
    throw new Error("Gemini returned an empty response while extracting the webpage.");
  }

  return parseGeminiImportJson(normalizeRawGeminiObject(text));
}

/**
 * Second-pass verification: asks Gemini to independently solve each extracted question
 * WITHOUT showing the extracted answer key, so mismatches can be flagged for human review.
 */
export async function recomputeAnswersForVerification(
  questions: ExtractedQuestion[]
): Promise<Map<number, CorrectAnswerValue>> {
  const map = new Map<number, CorrectAnswerValue>();
  if (questions.length === 0) return map;

  try {
    const ai = getClient();
    const compact = questions.slice(0, 40).map((q, index) => ({
      index,
      type: q.type,
      marks: q.marks,
      question: q.bodyHtml,
      options: q.options.map((o, idx) => `${idx}: ${o.textHtml}`),
    }));

    const response = await ai.models.generateContent({
      model: DEFAULT_MODEL,
      contents: `Solve each GATE CSE question independently. Return only the JSON answers using 0-based indices for MCQ/MSQ or numeric value/range for NAT.\n\n${JSON.stringify(
        compact
      )}`,
      config: {
        systemInstruction:
          "You are a GATE CSE solver double-checking exam questions. Return concise, accurate answers.",
        responseMimeType: "application/json",
        responseSchema: RECOMPUTE_SCHEMA,
        temperature: 0,
      },
    });

    const raw = response.text;
    if (!raw) return map;
    const parsed = JSON.parse(raw) as {
      answers?: Array<{ index: number; recomputedAnswer: string | null }>;
    };
    for (const item of parsed.answers ?? []) {
      map.set(item.index, decodeJsonAnswerString(item.recomputedAnswer));
    }
  } catch (err) {
    console.warn("Recomputation verification skipped:", err);
  }

  return map;
}

/**
 * Generates a clear, step-by-step GATE CSE solution explanation in clean HTML
 * consistent with the verified official answer key.
 */
export async function generateQuestionExplanation(params: {
  subjectName: string;
  topicName: string;
  source: string;
  marks: number;
  type: "MCQ" | "MSQ" | "NAT";
  bodyHtml: string;
  options: Array<{ label?: string | null; textHtml: string }>;
  correctAnswer: CorrectAnswerValue;
}): Promise<string> {
  const ai = getClient();

  const optionLabels = ["A", "B", "C", "D", "E", "F"];
  const optionsText =
    params.options.length > 0
      ? params.options
          .map((o, idx) => `(${o.label || optionLabels[idx] || idx + 1}) ${o.textHtml}`)
          .join("\n")
      : "(None — Numerical Answer Type)";

  let keyLabel = "N/A";
  if (params.type === "MCQ" && typeof params.correctAnswer === "number") {
    keyLabel = optionLabels[params.correctAnswer] ?? String(params.correctAnswer);
  } else if (params.type === "MSQ" && Array.isArray(params.correctAnswer)) {
    keyLabel = params.correctAnswer.map((i) => optionLabels[i] ?? String(i)).join(", ");
  } else if (params.type === "NAT") {
    if (Array.isArray(params.correctAnswer) && params.correctAnswer.length === 2) {
      keyLabel = `${params.correctAnswer[0]} to ${params.correctAnswer[1]}`;
    } else if (params.correctAnswer !== null && params.correctAnswer !== undefined) {
      keyLabel = String(params.correctAnswer);
    }
  }

  const prompt = `Subject: ${params.subjectName}
Topic: ${params.topicName}
Source: ${params.source} (${params.marks} mark${params.marks > 1 ? "s" : ""}, ${params.type})

Question (HTML):
${params.bodyHtml}

Options:
${optionsText}

Official Correct Answer: ${keyLabel}

Write a clear, accurate, step-by-step GATE CSE solution explaining how to arrive at the official answer (${keyLabel}).`;

  const response = await ai.models.generateContent({
    model: DEFAULT_MODEL,
    contents: prompt,
    config: {
      systemInstruction: `You are an expert GATE CSE tutor writing concise, rigorous step-by-step solutions.
Formatting rules:
- Return clean HTML fragments ONLY (no markdown code fences, no <html>/<body> wrappers).
- Use <p>, <ol>, <ul>, <li>, <strong>, <em>, <sup>, <sub>, <table>, and <pre><code> where helpful.
- Use standard Unicode math symbols (→, ≤, ≥, ≠, ∈, ∀, ∃, ∧, ∨, ¬, ∑, ∫, π, √, ×, −, ∞).
- Show every key formula, substitution, or table/trace step clearly.
- For MCQ/MSQ, briefly explain why the correct option(s) hold and (when useful) why the common distractors fail.
- Never contradict the given Official Correct Answer.`,
      temperature: 0.2,
    },
  });

  const rawText = (response.text ?? "").trim();
  const stripped = rawText
    .replace(/^```html\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();

  if (!stripped) {
    throw new Error("Gemini returned an empty explanation.");
  }

  return sanitizeQuestionHtml(stripped);
}
