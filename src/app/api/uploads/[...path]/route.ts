import fs from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import { requireImportAccess } from "@/lib/auth-helpers";
import { getUploadBaseDir } from "@/lib/pdf-extractor";

export async function GET(
  _request: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  const { user, response } = await requireImportAccess();
  if (!user) return response!;

  const { path: segments } = await context.params;
  const baseDir = getUploadBaseDir();
  const resolved = path.resolve(baseDir, ...segments);

  // Prevent directory traversal outside upload root
  if (!resolved.startsWith(baseDir + path.sep)) {
    return NextResponse.json({ error: "Invalid path" }, { status: 400 });
  }

  try {
    const data = await fs.readFile(resolved);
    const ext = path.extname(resolved).toLowerCase();
    const contentType =
      ext === ".pdf"
        ? "application/pdf"
        : ext === ".png"
        ? "image/png"
        : ext === ".jpg" || ext === ".jpeg"
        ? "image/jpeg"
        : "application/octet-stream";

    return new NextResponse(data, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }
}
