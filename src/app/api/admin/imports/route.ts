import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireImportAccess } from "@/lib/auth-helpers";
import { sanitizeQuestionHtml } from "@/lib/html-sanitize";
import { slugify } from "@/lib/format";
import {
  applyRecomputedCheck,
  normalizeExtractedQuestion,
  type ExtractedQuestion,
  type SkippedItemInput,
} from "@/lib/import-schema";
import {
  extractQuestionsFromPdfBuffer,
  extractQuestionsFromWebContent,
  recomputeAnswersForVerification,
} from "@/lib/gemini";
import { extractPdfText, saveUploadedPdf } from "@/lib/pdf-extractor";
import { fetchAllowedWebPage } from "@/lib/url-fetcher";

const urlImportSchema = z.object({
  url: z.string().url(),
  consentGiven: z.literal(true, {
    errorMap: () => ({
      message: "Please confirm you are allowed to import this content for personal study.",
    }),
  }),
});

async function ensureSubjectAndTopic(subjectName: string, topicName: string) {
  const sName = subjectName.trim() || "General Computer Science";
  const sSlug = slugify(sName) || "general-cs";
  const subject = await prisma.subject.upsert({
    where: { slug: sSlug },
    update: {},
    create: { name: sName, slug: sSlug, sortOrder: 10 },
  });

  const tName = topicName.trim() || "Miscellaneous";
  const tSlug = slugify(tName) || "misc";
  const topic = await prisma.topic.upsert({
    where: { subjectId_slug: { subjectId: subject.id, slug: tSlug } },
    update: {},
    create: { subjectId: subject.id, name: tName, slug: tSlug, sortOrder: 10 },
  });

  return { subjectId: subject.id, topicId: topic.id };
}

async function persistExtractedQuestions(params: {
  importId: string;
  questions: ExtractedQuestion[];
  skipped: SkippedItemInput[];
  storagePath?: string | null;
}) {
  const recomputedMap = await recomputeAnswersForVerification(params.questions);

  let flaggedCount = 0;

  for (let i = 0; i < params.questions.length; i += 1) {
    const raw = params.questions[i];
    const { subjectId, topicId } = await ensureSubjectAndTopic(raw.subjectName, raw.topicName);
    const { correctAnswer, flags: baseFlags, normalizedOptions } = normalizeExtractedQuestion(raw);
    const recomputed = recomputedMap.get(i) ?? null;
    const flags = applyRecomputedCheck(raw.type, correctAnswer, recomputed, baseFlags);

    if (flags.length > 0) flaggedCount += 1;

    await prisma.question.create({
      data: {
        subjectId,
        topicId,
        source: raw.source || "Imported",
        year: raw.year ?? null,
        marks: raw.marks === 2 ? 2 : 1,
        type: raw.type,
        bodyHtml: sanitizeQuestionHtml(raw.bodyHtml),
        options: normalizedOptions.map((o) => ({
          label: o.label,
          textHtml: sanitizeQuestionHtml(o.textHtml),
        })),
        correctAnswer: correctAnswer as object,
        explanationHtml: sanitizeQuestionHtml(raw.explanationHtml),
        status: "DRAFT",
        confidence: raw.confidence,
        flags,
        recomputedAnswer: recomputed as object,
        originalExcerpt: raw.originalExcerpt || "",
        originalPage: raw.originalPage ?? null,
        originalImagePaths: params.storagePath ? [`/api/uploads/${params.storagePath}`] : [],
        createdFromId: params.importId,
      },
    });
  }

  return prisma.import.update({
    where: { id: params.importId },
    data: {
      status: "READY_FOR_REVIEW",
      skippedItems: params.skipped,
      stats: {
        totalFound: params.questions.length + params.skipped.length,
        draftCount: params.questions.length,
        approvedCount: 0,
        rejectedCount: 0,
        skippedCount: params.skipped.length,
        flaggedCount,
      },
    },
  });
}

export async function GET() {
  const { user, response } = await requireImportAccess();
  if (!user) return response!;

  const imports = await prisma.import.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return NextResponse.json({ imports });
}

export async function POST(request: Request) {
  const { user, response } = await requireImportAccess();
  if (!user) return response!;

  if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY.trim() === "") {
    return NextResponse.json(
      {
        error:
          "GEMINI_API_KEY is not configured. Add it in Vercel Project Settings → Environment Variables (or your local .env) and redeploy to run PDF/URL extraction.",
      },
      { status: 503 }
    );
  }

  const contentType = request.headers.get("content-type") ?? "";

  if (contentType.includes("multipart/form-data")) {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Please select a PDF file to upload." }, { status: 400 });
    }
    if (!file.name.toLowerCase().endsWith(".pdf") && file.type !== "application/pdf") {
      return NextResponse.json({ error: "Only PDF files are supported." }, { status: 400 });
    }
    if (file.size > 20 * 1024 * 1024) {
      return NextResponse.json({ error: "PDF file must be smaller than 20 MB." }, { status: 400 });
    }

    const imp = await prisma.import.create({
      data: {
        uploadedById: user.id,
        type: "PDF",
        filename: file.name,
        status: "PROCESSING",
        consentGiven: true,
        stats: {
          totalFound: 0,
          draftCount: 0,
          approvedCount: 0,
          rejectedCount: 0,
          skippedCount: 0,
          flaggedCount: 0,
        },
        skippedItems: [],
      },
    });

    try {
      const buffer = Buffer.from(await file.arrayBuffer());
      const { relativePath } = await saveUploadedPdf(imp.id, file.name, buffer);
      if (relativePath) {
        await prisma.import.update({
          where: { id: imp.id },
          data: { storagePath: relativePath },
        });
      }

      const { text } = await extractPdfText(buffer);
      const payload = await extractQuestionsFromPdfBuffer({
        pdfBuffer: buffer,
        filename: file.name,
        extractedTextFallback: text,
      });

      const updated = await persistExtractedQuestions({
        importId: imp.id,
        questions: payload.questions,
        skipped: payload.skipped,
        storagePath: relativePath,
      });

      return NextResponse.json({ importRecord: updated }, { status: 201 });
    } catch (err) {
      const message = err instanceof Error ? err.message : "PDF extraction failed";
      await prisma.import.update({
        where: { id: imp.id },
        data: { status: "FAILED", errorMessage: message },
      });
      return NextResponse.json({ error: message, importId: imp.id }, { status: 500 });
    }
  }

  // URL import (JSON body)
  const body = await request.json().catch(() => null);
  const parsed = urlImportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid URL import request" },
      { status: 400 }
    );
  }

  const imp = await prisma.import.create({
    data: {
      uploadedById: user.id,
      type: "URL",
      url: parsed.data.url,
      status: "PROCESSING",
      consentGiven: true,
      stats: {
        totalFound: 0,
        draftCount: 0,
        approvedCount: 0,
        rejectedCount: 0,
        skippedCount: 0,
        flaggedCount: 0,
      },
      skippedItems: [],
    },
  });

  try {
    const page = await fetchAllowedWebPage(parsed.data.url);
    await prisma.import.update({
      where: { id: imp.id },
      data: { robotsAllowed: page.robotsAllowed },
    });

    const payload = await extractQuestionsFromWebContent({
      url: parsed.data.url,
      title: page.title,
      htmlSnippet: page.htmlSnippet,
      text: page.text,
    });

    const updated = await persistExtractedQuestions({
      importId: imp.id,
      questions: payload.questions,
      skipped: payload.skipped,
      storagePath: null,
    });

    return NextResponse.json({ importRecord: updated }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "URL extraction failed";
    await prisma.import.update({
      where: { id: imp.id },
      data: { status: "FAILED", robotsAllowed: false, errorMessage: message },
    });
    return NextResponse.json({ error: message, importId: imp.id }, { status: 400 });
  }
}
