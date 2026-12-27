import { describe, it, expect } from "vitest";
import {
  applyRecomputedCheck,
  normalizeExtractedQuestion,
  parseGeminiImportJson,
} from "../src/lib/import-schema";
import { sanitizeQuestionHtml } from "../src/lib/html-sanitize";

describe("Gemini import JSON validation", () => {
  it("parses valid fenced JSON containing MCQ, MSQ, NAT, and skipped items", () => {
    const raw = "```json\n" + JSON.stringify({
      questions: [
        {
          subjectName: "Operating Systems",
          topicName: "Deadlock",
          source: "GATE CSE 2024 Set 1",
          year: 2024,
          marks: 2,
          type: "NAT",
          bodyHtml: "<p>Compute minimum resources.</p>",
          options: [],
          correctAnswer: [4.5, 4.7],
          explanationHtml: "<p>Using banker formula.</p>",
          confidence: "HIGH",
          originalExcerpt: "Compute minimum resources.",
          hasImageOrDiagram: false,
        },
      ],
      skipped: [
        {
          reference: "Q12",
          reason: "Requires drawing an ER diagram",
          excerpt: "Draw an ER diagram for a hospital.",
        },
      ],
    }) + "\n```";

    const parsed = parseGeminiImportJson(raw);
    expect(parsed.questions).toHaveLength(1);
    expect(parsed.skipped).toHaveLength(1);
    const norm = normalizeExtractedQuestion(parsed.questions[0]);
    expect(norm.correctAnswer).toEqual([4.5, 4.7]);
    expect(norm.flags).toEqual([]);
  });

  it("flags missing keys, out-of-range MCQ index, low confidence, and diagrams", () => {
    const parsed = parseGeminiImportJson(
      JSON.stringify({
        questions: [
          {
            subjectName: "DBMS",
            topicName: "SQL",
            source: "PDF Import",
            marks: 1,
            type: "MCQ",
            bodyHtml: "<p>Pick one</p>",
            options: [{ textHtml: "A" }, { textHtml: "B" }],
            correctAnswer: 5, // invalid index
            explanationHtml: "",
            confidence: "LOW",
            originalExcerpt: "Pick one",
            hasImageOrDiagram: true,
          },
        ],
        skipped: [],
      })
    );

    const norm = normalizeExtractedQuestion(parsed.questions[0]);
    expect(norm.correctAnswer).toBeNull();
    expect(norm.flags).toContain("MISSING_KEY");
    expect(norm.flags).toContain("INVALID_ANSWER_KEY");
    expect(norm.flags).toContain("LOW_CONFIDENCE");
    expect(norm.flags).toContain("HAS_IMAGE");
  });

  it("flags ANSWER_MISMATCH when recomputed answer disagrees", () => {
    const flags1 = applyRecomputedCheck("MCQ", 1, 2, []);
    expect(flags1).toContain("ANSWER_MISMATCH");

    const flags2 = applyRecomputedCheck("NAT", [10, 12], 11, []);
    expect(flags2).not.toContain("ANSWER_MISMATCH");
  });

  it("rejects malformed JSON schema", () => {
    expect(() =>
      parseGeminiImportJson(
        JSON.stringify({
          questions: [{ type: "ESSAY", marks: 5 }],
        })
      )
    ).toThrow();
  });

  it("normalizes NAT options to empty array", () => {
    const parsed = parseGeminiImportJson(
      JSON.stringify({
        questions: [
          {
            subjectName: "OS",
            topicName: "Memory",
            source: "Test",
            marks: 2,
            type: "NAT",
            bodyHtml: "<p>Page size?</p>",
            options: [{ textHtml: "stray" }],
            correctAnswer: 4,
            explanationHtml: "",
            confidence: "HIGH",
            originalExcerpt: "Page size?",
            hasImageOrDiagram: false,
          },
        ],
      })
    );
    const norm = normalizeExtractedQuestion(parsed.questions[0]);
    expect(norm.normalizedOptions).toEqual([]);
    expect(norm.correctAnswer).toBe(4);
  });
});

describe("HTML sanitization for imported content", () => {
  it("preserves safe tables and code blocks while stripping scripts and event handlers", () => {
    const dirty = `<div><p>Hello</p><script>alert(1)</script><table><thead><tr><th>A</th></tr></thead><tbody><tr><td onclick="bad()">1</td></tr></tbody></table><pre><code>SELECT * FROM R;</code></pre></div>`;
    const clean = sanitizeQuestionHtml(dirty);
    expect(clean).toContain("<table>");
    expect(clean).toContain("<pre><code>SELECT * FROM R;</code></pre>");
    expect(clean).not.toContain("<script>");
    expect(clean).not.toContain("alert(1)");
    expect(clean).not.toContain("onclick");
  });
});
