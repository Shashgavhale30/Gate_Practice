"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  FileUp,
  Globe,
  Loader2,
  ShieldAlert,
} from "lucide-react";

interface ImportRow {
  id: string;
  type: "PDF" | "URL";
  filename: string | null;
  url: string | null;
  status: "PENDING" | "PROCESSING" | "READY_FOR_REVIEW" | "COMPLETED" | "FAILED";
  errorMessage: string | null;
  stats: {
    totalFound: number;
    draftCount: number;
    approvedCount: number;
    rejectedCount: number;
    skippedCount: number;
    flaggedCount: number;
  };
  createdAt: string;
}

export function ImportUploader() {
  const router = useRouter();
  const [tab, setTab] = useState<"PDF" | "URL">("PDF");
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState("");
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<ImportRow[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);

  async function loadHistory() {
    try {
      const res = await fetch("/api/admin/imports");
      if (res.ok) {
        const data = await res.json();
        setHistory(data.imports ?? []);
      }
    } finally {
      setLoadingHistory(false);
    }
  }

  useEffect(() => {
    loadHistory();
  }, []);

  async function handlePdfSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) {
      setError("Please select a PDF file first.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/admin/imports", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "PDF extraction failed.");
        loadHistory();
        return;
      }
      router.push(`/admin/imports/${data.importRecord.id}`);
    } catch {
      setError("Network error while uploading PDF.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUrlSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!consent) {
      setError("Please acknowledge the personal study permission checkbox.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/imports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: url.trim(), consentGiven: consent }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "URL extraction failed.");
        loadHistory();
        return;
      }
      router.push(`/admin/imports/${data.importRecord.id}`);
    } catch {
      setError("Network error while importing URL.");
    } finally {
      setSubmitting(false);
    }
  }

  function statusBadge(status: ImportRow["status"]) {
    switch (status) {
      case "READY_FOR_REVIEW":
        return "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300";
      case "COMPLETED":
        return "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300";
      case "FAILED":
        return "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300";
      default:
        return "bg-surface-muted text-ink-muted";
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">
          Import Questions (PDF or URL)
        </h1>
        <p className="mt-1 text-sm text-ink-muted">
          Extracts questions with Gemini structured JSON output, preserves tables &amp; code blocks,
          cross-checks answers, and sends every item to the review screen as a{" "}
          <strong>draft</strong>. Nothing is published automatically.
        </p>
      </div>

      <section className="rounded-xl border border-line bg-surface p-6 shadow-xs">
        <div className="mb-5 flex gap-2 border-b border-line pb-3">
          <button
            type="button"
            onClick={() => {
              setTab("PDF");
              setError(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition ${
              tab === "PDF"
                ? "bg-accent text-white"
                : "bg-surface-muted text-ink hover:bg-line/50"
            }`}
          >
            <FileUp className="h-4 w-4" />
            Upload PDF
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("URL");
              setError(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition ${
              tab === "URL"
                ? "bg-accent text-white"
                : "bg-surface-muted text-ink hover:bg-line/50"
            }`}
          >
            <Globe className="h-4 w-4" />
            Paste URL
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2 rounded-lg border border-red-300 bg-red-50 px-3 py-2.5 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {tab === "PDF" ? (
          <form onSubmit={handlePdfSubmit} className="space-y-4">
            <label
              htmlFor="pdf-file"
              className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-line bg-canvas px-6 py-10 text-center transition hover:border-accent"
            >
              <FileUp className="h-8 w-8 text-accent" />
              <span className="mt-3 text-sm font-medium text-ink">
                {file ? file.name : "Click to choose a GATE PDF paper (max 20 MB)"}
              </span>
              <span className="mt-1 text-xs text-ink-muted">
                Include the answer key in the same PDF for automatic matching &amp; verification.
              </span>
              <input
                id="pdf-file"
                type="file"
                accept=".pdf,application/pdf"
                className="sr-only"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </label>

            <button
              type="submit"
              disabled={submitting || !file}
              className="inline-flex items-center gap-2 rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-accent-hover disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Extracting &amp; verifying with Gemini…
                </>
              ) : (
                <>
                  <FileUp className="h-4 w-4" />
                  Extract Questions to Draft
                </>
              )}
            </button>
          </form>
        ) : (
          <form onSubmit={handleUrlSubmit} className="space-y-4">
            <div className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-semibold">Copyright &amp; robots.txt notice</p>
                <p className="mt-0.5">
                  Only import pages you are allowed to use for personal study. We automatically
                  check the site&apos;s <code className="font-mono">robots.txt</code> and refuse
                  disallowed or private/internal URLs.
                </p>
              </div>
            </div>

            <div>
              <label htmlFor="import-url" className="mb-1 block text-sm font-medium text-ink">
                Chapter or question page URL
              </label>
              <input
                id="import-url"
                type="url"
                required
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://example.org/gate-cse/operating-systems"
                className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink focus:border-accent"
              />
            </div>

            <label className="flex items-start gap-2 text-xs text-ink">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-accent"
              />
              <span>
                I confirm that I have permission to import this page for personal study only.
              </span>
            </label>

            <button
              type="submit"
              disabled={submitting || !url.trim() || !consent}
              className="inline-flex items-center gap-2 rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-accent-hover disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Checking robots.txt &amp; extracting…
                </>
              ) : (
                <>
                  <Globe className="h-4 w-4" />
                  Fetch &amp; Extract to Draft
                </>
              )}
            </button>
          </form>
        )}
      </section>

      {/* Import History */}
      <section className="rounded-xl border border-line bg-surface p-5">
        <h2 className="mb-4 text-sm font-semibold text-ink">Import History</h2>
        {loadingHistory ? (
          <p className="text-sm text-ink-muted">Loading history…</p>
        ) : history.length === 0 ? (
          <p className="text-sm text-ink-muted">No imports yet. Upload a PDF or paste a URL above.</p>
        ) : (
          <div className="divide-y divide-line">
            {history.map((imp) => (
              <div
                key={imp.id}
                className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[11px] font-semibold text-ink">
                      {imp.type}
                    </span>
                    <span className="truncate text-sm font-medium text-ink">
                      {imp.filename || imp.url}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${statusBadge(
                        imp.status
                      )}`}
                    >
                      {imp.status.replaceAll("_", " ")}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-ink-muted">
                    <span>{new Date(imp.createdAt).toLocaleString()}</span>
                    <span className="font-mono">
                      Draft: {imp.stats.draftCount} · Approved: {imp.stats.approvedCount} · Skipped:{" "}
                      {imp.stats.skippedCount}
                    </span>
                    {imp.stats.flaggedCount > 0 && (
                      <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                        <AlertTriangle className="h-3 w-3" /> {imp.stats.flaggedCount} flagged
                      </span>
                    )}
                    {imp.status === "COMPLETED" && (
                      <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-3 w-3" /> Reviewed
                      </span>
                    )}
                  </div>
                  {imp.errorMessage && (
                    <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                      {imp.errorMessage}
                    </p>
                  )}
                </div>

                {imp.status !== "FAILED" && (
                  <Link
                    href={`/admin/imports/${imp.id}`}
                    className="shrink-0 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink transition hover:bg-surface-muted"
                  >
                    Open Review →
                  </Link>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
