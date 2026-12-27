# GATE Practice

A full-stack **GATE CSE** timed test & question-import platform built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS v4**, **Prisma + MongoDB Atlas**, **Auth.js v5**, and the **Gemini API**.

## Features

- **Subject & Topic Test Builder** — Filter by subject, topic, Random N, 1-mark only, 2-mark only, or NAT only. Official timing at **1.8 minutes per mark**.
- **Authentic GATE Exam Interface** — Tables & `<pre><code>` blocks, tags (source, type, marks, negative marking), MCQ radios, MSQ checkboxes, NAT numeric input with on-screen keypad, color-coded question palette (responsive drawer on mobile), keyboard shortcuts, and light/dark theme.
- **Exact GATE Marking Engine** — MCQ `+1/+2` or `-1/3`/`-2/3`, MSQ exact set match (no partial, no negative), NAT exact value or inclusive `[low, high]` range (no negative), unanswered `0`.
- **Two Modes** — **Practice Mode** (instant feedback, explanation & lock after clicking MCQ or pressing Check Answer / Enter for MSQ & NAT) and **Exam Mode** (no reveals until submit, auto-submit on timeout, in-page confirmation modal).
- **Result & Review** — Score/total, accuracy, time used, filters (All, Correct, Wrong, Not attempted, Marked), bookmarks, personal notes, **Retake this set**, and **Retry wrong questions**.
- **Progress Dashboard** — Score & accuracy trend chart, per-topic accuracy & average time, weakest topics, most-skipped questions, bookmarks, and **Practice my weak topics**.
- **Gemini PDF & URL Importer** — Structured JSON extraction keeping original wording, real HTML `<table>` and `<pre><code>`, answer-key matching, independent second-pass verification (flags `ANSWER_MISMATCH`, `MISSING_KEY`, `LOW_CONFIDENCE`, `HAS_IMAGE`), skipped non-objective report, `robots.txt` + SSRF checks, and a **side-by-side draft review screen** (nothing publishes automatically).

---

## Setup (Local Development)

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   Copy `.env.example` to `.env` and fill in your values (never commit `.env`):
   ```bash
   cp .env.example .env
   ```

   | Variable | Description |
   | --- | --- |
   | `DATABASE_URL` | MongoDB Atlas URI (include database name, e.g. `/gate_practice`) or local replica set URI |
   | `AUTH_SECRET` | Random 32-byte base64 secret (`openssl rand -base64 32`) |
   | `AUTH_TRUST_HOST` | Set to `true` for Docker/proxy deployments |
   | `NEXTAUTH_URL` | Public URL of the app (e.g. `http://localhost:3000`) |
   | `GEMINI_API_KEY` | Your Gemini API key for PDF/URL question extraction (never hard-code) |
   | `GEMINI_MODEL` | Optional model override (default: `gemini-3.5-flash-lite`) |
   | `ALLOW_USER_IMPORTS` | `true` lets any signed-in user import & review; `false` restricts to `ADMIN` role |
   | `UPLOAD_DIR` | Directory where uploaded PDFs are stored (default: `./data/uploads`) |
   | `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` | Optional demo account credentials for seeding |

3. **Push Prisma schema & seed sample questions**
   ```bash
   npx prisma generate
   npx prisma db push
   npm run db:seed
   ```
   This loads **2 subjects** (Operating Systems, DBMS), **6 topics**, **20 realistic GATE CSE questions**, and the demo account (`demo@gatepractice.local` / `GateDemoPassword123!`).

4. **Run the app**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

---

## Running with Docker Compose

- **With MongoDB Atlas (default):** Ensure `.env` has your Atlas `DATABASE_URL` and `GEMINI_API_KEY`, then run:
  ```bash
  docker compose up --build
  ```
- **With local MongoDB replica set (offline dev):** Set `DATABASE_URL="mongodb://mongo:27017/gate_practice?replicaSet=rs0"` in `.env`, then run:
  ```bash
  docker compose --profile local-db up --build
  ```

---

## Importing a PDF or URL

1. Sign in and navigate to **Import** (`/admin/imports`).
2. **PDF**: Upload a previous-year GATE question paper PDF (up to 20 MB) that includes its answer key.
3. **URL**: Paste a webpage URL, confirm you have permission for personal study, and submit. The server automatically checks `robots.txt` and blocks private/local addresses.
4. Every extracted question enters **DRAFT** status — nothing appears in tests automatically.
5. On the **side-by-side review screen** (`/admin/imports/<id>`), compare the original excerpt/PDF preview against the extracted HTML, inspect any `MISSING_KEY`, `ANSWER_MISMATCH`, `LOW_CONFIDENCE`, or `HAS_IMAGE` flags, edit fields if needed, and click **Approve** or **Reject**.
6. Review the **Skipped Questions Report** at the bottom for any non-objective questions (diagrams, long written answers) that were excluded.

---

## Running Tests

```bash
npm test
npm run typecheck
```

Includes unit tests for:
- Exact GATE marking logic (MCQ 1/2 mark + negative penalties, MSQ exact sets, NAT exact/negative/inclusive ranges, full-precision summing, 1.8 min/mark timer math)
- Gemini import JSON validation (Zod schema, flags, missing keys, HTML XSS sanitization)
- URL SSRF guard & `robots.txt` compliance

---

## Backing Up the MongoDB Database

Using MongoDB Database Tools (`mongodump` / `mongorestore`):

```bash
# Backup (Atlas or local)
mongodump --uri="$DATABASE_URL" --out="./backups/$(date +%Y-%m-%d)"

# Restore
mongorestore --uri="$DATABASE_URL" "./backups/2026-12-27"
```

> **Security Tip:** Keep `.env` and `./backups/` out of Git. If you ever accidentally expose your Atlas password, rotate it immediately under **Atlas → Database Access**.
