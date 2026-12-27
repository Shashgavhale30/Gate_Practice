import fs from "fs/promises";
import path from "path";

export function getUploadBaseDir(): string {
  if (process.env.UPLOAD_DIR) {
    return path.resolve(process.cwd(), process.env.UPLOAD_DIR);
  }
  // On Vercel serverless, the project root filesystem is read-only; only /tmp is writable.
  if (process.env.VERCEL === "1") {
    return path.resolve("/tmp", "gate-practice-uploads");
  }
  return path.resolve(process.cwd(), "./data/uploads");
}

export async function saveUploadedPdf(importId: string, filename: string, buffer: Buffer): Promise<{
  relativePath: string;
  absolutePath: string;
}> {
  const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, "_");
  const baseDir = getUploadBaseDir();
  const folder = path.join(baseDir, importId);
  await fs.mkdir(folder, { recursive: true });
  const absolutePath = path.join(folder, safeName);
  await fs.writeFile(absolutePath, buffer);
  return {
    relativePath: `${importId}/${safeName}`,
    absolutePath,
  };
}

/**
 * Extracts raw text from a PDF buffer using pdf-parse.
 * Gracefully degrades to empty string if a PDF is scanned/image-only.
 */
export async function extractPdfText(buffer: Buffer): Promise<{ text: string; numPages: number }> {
  try {
    // Dynamic import avoids build-time test file read quirk in pdf-parse
    const pdfParseModule = await import("pdf-parse/lib/pdf-parse.js");
    const pdfParse = pdfParseModule.default ?? pdfParseModule;
    const data = await pdfParse(buffer);
    return {
      text: data.text ?? "",
      numPages: data.numpages ?? 0,
    };
  } catch (err) {
    console.warn("pdf-parse text extraction failed, continuing with Gemini PDF vision:", err);
    return { text: "", numPages: 0 };
  }
}
