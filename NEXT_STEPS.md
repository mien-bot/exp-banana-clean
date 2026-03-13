# Next Steps to Make the Project Work

Last updated: 2026-03-13

## Current State

Backend API routes and frontend UI are both built. The core workflow (upload → analyze → generate) is wired end-to-end, but there are issues preventing it from actually working.

---

## Critical Issues

### 1. Field name mismatch in `/api/analyze`

`app/page.tsx:86` sends `{ imageUrl }` but `app/api/analyze/route.ts:243` reads `bodyRecord?.image`. The analyze endpoint never receives the image.

### 2. Format mismatch in `/api/analyze`

The upload returns an R2 URL (e.g. `https://pub-xxx.r2.dev/originals/...`), but the analyze endpoint expects a base64 data URL (`data:image/png;base64,...`). After upload, the frontend passes the R2 URL directly — it never converts it to a data URL before calling analyze.

### 3. CORS on R2 for `/api/generate`

`page.tsx:139-158` uses `urlToDataUrl()` to fetch the R2 URL client-side and convert to data URL before calling generate. This will fail if the R2 bucket doesn't have CORS headers allowing the app's origin.

### 4. No Postgres configured (non-blocking)

History panel, project persistence, and usage event logging will silently fail or be skipped. The core flow still works without it.

### 5. No Redis configured (non-blocking)

Rate limiting and analysis caching fall back to in-memory, which resets on every server restart. Fine for dev.

---

## Steps (in order)

### Step 1: Fix the analyze data flow

Two options:

- **(A) Client-side approach**: After upload, convert the R2 URL to a data URL on the client, then send it as `image` (not `imageUrl`) to `/api/analyze`. This means reading the uploaded file into a data URL before sending.
- **(B) Server-side approach (simpler)**: Skip uploading to R2 first. Instead, read the file as a data URL on the client directly and send that to both `/api/analyze` and `/api/generate`. Only upload to R2 for persistence after generation. This avoids the CORS problem entirely.

### Step 2: Configure R2 CORS (if keeping current upload-first flow)

Add CORS rules to the Cloudflare R2 bucket allowing the dev origin (`http://localhost:3000`) and the production domain.

### Step 3: Test the end-to-end flow locally

```bash
npm run dev
```

Upload an image → verify analyze returns structured JSON → verify generate returns an image.

### Step 4: Add Postgres for persistence (optional for MVP)

Set up a Vercel Postgres or Neon database, add `POSTGRES_URL` to `.env.local`. This enables the history panel and project tracking.

### Step 5: Add Redis for production rate limiting (optional)

Set up Upstash Redis and add `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` to `.env.local`.

### Step 6: Deploy

The app targets Vercel (Next.js 16, `@vercel/analytics`, `@vercel/blob`, `@vercel/postgres`). Deploy to Vercel and add all env vars in the dashboard.
