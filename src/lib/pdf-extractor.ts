import fs from "fs/promises";
import path from "path";

export function getUploadBaseDir(): string {
  const isServerless = Boolean(
    process.env.VERCEL ||
      process.env.VERCEL_ENV ||
      process.env.AWS_LAMBDA_FUNCTION_NAME ||
      process.cwd().startsWith("/var/task")
  );
  if (process.env.UPLOAD_DIR && !isServerless) {
    return path.resolve(process.cwd(), process.env.UPLOAD_DIR);
  }
  if (process.env.UPLOAD_DIR && path.isAbsolute(process.env.UPLOAD_DIR)) {
    return process.env.UPLOAD_DIR;
  }
  // On Vercel/AWS Lambda serverless, the project root (/var/task) is read-only; only /tmp is writable.
  if (isServerless) {
    return path.resolve("/tmp", "gate-practice-uploads");
  }
  return path.resolve(process.cwd(), "./data/uploads");
}

export async function saveUploadedPdf(importId: string, filename: string, buffer: Buffer): Promise<{
  relativePath: string | null;
  absolutePath: string | null;
}> {
  const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, "_");
  const candidates = [getUploadBaseDir(), path.resolve("/tmp", "gate-practice-uploads")];

  for (const baseDir of [...new Set(candidates)]) {
    try {
      const folder = path.join(baseDir, importId);
      await fs.mkdir(folder, { recursive: true });
      const absolutePath = path.join(folder, safeName);
      await fs.writeFile(absolutePath, buffer);
      return {
        relativePath: `${importId}/${safeName}`,
        absolutePath,
      };
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code === "EROFS" || code === "EACCES" || code === "EPERM") {
        continue;
      }
      throw err;
    }
  }

  console.warn("Could not persist PDF preview to disk; continuing with in-memory extraction.");
  return { relativePath: null, absolutePath: null };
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
