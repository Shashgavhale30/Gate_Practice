import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireImportAccess } from "@/lib/auth-helpers";
import { sanitizeQuestionHtml } from "@/lib/html-sanitize";

const updateQuestionSchema = z.object({
  subjectId: z.string().optional(),
  topicId: z.string().optional(),
  source: z.string().trim().min(1).optional(),
  year: z.number().int().min(1990).max(2100).nullable().optional(),
  marks: z.union([z.literal(1), z.literal(2)]).optional(),
  type: z.enum(["MCQ", "MSQ", "NAT"]).optional(),
  bodyHtml: z.string().min(1).optional(),
  options: z
    .array(z.object({ label: z.string().optional(), textHtml: z.string() }))
    .optional(),
  correctAnswer: z
    .union([z.number().finite(), z.array(z.number().finite()), z.null()])
    .optional(),
  explanationHtml: z.string().optional(),
  status: z.enum(["DRAFT", "APPROVED", "REJECTED"]).optional(),
  reviewNote: z.string().max(1000).optional(),
});

async function refreshImportStats(importId: string) {
  const imp = await prisma.import.findUnique({ where: { id: importId } });
  if (!imp) return;

  const qs = await prisma.question.findMany({
    where: { createdFromId: importId },
    select: { status: true, flags: true },
  });

  const draftCount = qs.filter((q) => q.status === "DRAFT").length;
  const approvedCount = qs.filter((q) => q.status === "APPROVED").length;
  const rejectedCount = qs.filter((q) => q.status === "REJECTED").length;
  const flaggedCount = qs.filter((q) => q.flags.length > 0 && q.status === "DRAFT").length;

  await prisma.import.update({
    where: { id: importId },
    data: {
      status: draftCount === 0 ? "COMPLETED" : "READY_FOR_REVIEW",
      stats: {
        totalFound: qs.length + imp.skippedItems.length,
        draftCount,
        approvedCount,
        rejectedCount,
        skippedCount: imp.skippedItems.length,
        flaggedCount,
      },
    },
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ questionId: string }> }
) {
  const { user, response } = await requireImportAccess();
  if (!user) return response!;

  const { questionId } = await context.params;
  const body = await request.json();
  const parsed = updateQuestionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid question update" },
      { status: 400 }
    );
  }

  const existing = await prisma.question.findUnique({ where: { id: questionId } });
  if (!existing) {
    return NextResponse.json({ error: "Question not found" }, { status: 404 });
  }

  const data = parsed.data;
  const nextType = data.type ?? existing.type;
  const nextAnswer =
    data.correctAnswer !== undefined ? data.correctAnswer : existing.correctAnswer;

  if (data.status === "APPROVED" && (nextAnswer === null || nextAnswer === undefined)) {
    return NextResponse.json(
      { error: "Cannot approve a question without a valid answer key." },
      { status: 400 }
    );
  }

  const updated = await prisma.question.update({
    where: { id: questionId },
    data: {
      ...(data.subjectId ? { subjectId: data.subjectId } : {}),
      ...(data.topicId ? { topicId: data.topicId } : {}),
      ...(data.source ? { source: data.source } : {}),
      ...(data.year !== undefined ? { year: data.year } : {}),
      ...(data.marks ? { marks: data.marks } : {}),
      ...(data.type ? { type: data.type } : {}),
      ...(data.bodyHtml !== undefined ? { bodyHtml: sanitizeQuestionHtml(data.bodyHtml) } : {}),
      ...(data.options !== undefined
        ? {
            options:
              nextType === "NAT"
                ? []
                : data.options.map((o, idx) => ({
                    label: o.label?.trim() || String.fromCharCode(65 + idx),
                    textHtml: sanitizeQuestionHtml(o.textHtml),
                  })),
          }
        : {}),
      ...(data.correctAnswer !== undefined ? { correctAnswer: data.correctAnswer as object } : {}),
      ...(data.explanationHtml !== undefined
        ? { explanationHtml: sanitizeQuestionHtml(data.explanationHtml) }
        : {}),
      ...(data.status ? { status: data.status } : {}),
      ...(data.reviewNote !== undefined ? { reviewNote: data.reviewNote } : {}),
    },
    include: {
      subject: { select: { id: true, name: true } },
      topic: { select: { id: true, name: true } },
    },
  });

  if (updated.createdFromId) {
    await refreshImportStats(updated.createdFromId);
  }

  return NextResponse.json({ question: updated });
}
