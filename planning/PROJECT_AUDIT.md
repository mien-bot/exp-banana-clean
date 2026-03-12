# PROJECT AUDIT

Last updated: 2026-03-12
Project path: `C:\Users\Ian Liu\Documents\Projects\b_h1Uj0Y91wAn-1773216867721`
Reference backend: `C:\Users\Ian Liu\Documents\Projects\nanobanana-web`

## 1) Stack detected

- Framework: Next.js App Router (`app/`), React 19, TypeScript.
- Styling/UI: Tailwind v4, shadcn/ui + Radix, Framer Motion.
- Runtime model: currently client-heavy demo UI, no API routes in this repo yet.
- Build tooling: `next dev/build/start`, `tsc` available.

Key files:
- `app/page.tsx`
- `app/layout.tsx`
- `components/banana-studio/*`
- `package.json`
- `next.config.mjs`

## 2) What already exists

### Frontend workflow exists (mock only)

- Upload panel with drag/drop, preview, simulated progress:
  - `components/banana-studio/upload-panel.tsx`
- Analysis panel with JSON/visual view:
  - `components/banana-studio/analysis-panel.tsx`
- Prompt controls with style/regions/sliders:
  - `components/banana-studio/prompt-panel.tsx`
- Output compare panel + generation phases:
  - `components/banana-studio/output-panel.tsx`
- Page orchestrator with mock analysis data and simulated generation:
  - `app/page.tsx`

### Existing docs

- `docs/NANOBANANA_WEBSITE_BUILD_PLAN.md`
- `docs/NANOBANANA_PROGRESS_TRACKER.md`

## 3) What is missing in this repo

- No `app/api/*` routes yet.
- No backend provider abstraction in current repo.
- No storage layer (`R2`/`Blob`) in current repo.
- No DB schema or persistence layer in current repo.
- No model-selection system in current repo.
- No masked editing UI and no `/api/inpaint`.

## 4) Backend utilities available in reference project

Reference project contains reusable backend modules:
- API routes:
  - `app/api/analyze/route.ts`
  - `app/api/generate/route.ts`
  - `app/api/projects/route.ts`
  - `app/api/projects/[id]/route.ts`
  - `app/api/usage/route.ts`
- Core libs:
  - `lib/analysis.ts`
  - `lib/prompt-builder.ts`
  - `lib/request-guards.ts`
  - `lib/session.ts`
  - `lib/rate-limit.ts`
  - `lib/usage-meter.ts`
  - `lib/analysis-cache.ts`
  - `lib/storage.ts`
  - `lib/db.ts`
  - `lib/redis.ts`
  - `lib/client/projects.ts`
  - `db/schema.ts`

## 5) Env/config patterns detected

Local secret file exists in this repo:
- `.secrets.local`

Detected variable names (values redacted):
- `GOOGLE_API_KEY`
- `R2_ACCOUNT_ID`
- `R2_ACCESS_KEY_ID`
- `R2_SECRET_ACCESS_KEY`
- `R2_BUCKET`
- `R2_PUBLIC_BASE_URL`

Expected by reference backend for full production parity:
- `POSTGRES_URL`
- `UPSTASH_REDIS_REST_URL`
- `UPSTASH_REDIS_REST_TOKEN`
- `USAGE_API_TOKEN`
- optional `BLOB_READ_WRITE_TOKEN`
- optional `STORAGE_PROVIDER`, `R2_ENDPOINT`

## 6) Feasibility checks run

- `npx tsc --noEmit`: PASS.
- `npm run lint`: FAIL (`eslint` not installed).
- `npm run build`: FAIL in this sandbox because Google Fonts fetch is blocked (`next/font/google` in `app/layout.tsx`).

Interpretation:
- Codebase compiles at type level.
- Build/lint failures are tooling/environment issues, not blockers to architecture planning.

## 7) Risks and gaps

1. Secret hygiene risk:
- `.secrets.local` is present and not explicitly ignored by `.gitignore`.

2. Type safety risk:
- `next.config.mjs` currently sets `typescript.ignoreBuildErrors = true`.

3. Schema mismatch risk:
- Current UI `AnalysisData` shape is interior-design specific.
- Reference backend analysis schema uses different keys and structure.

4. API coupling risk:
- Current UI emits preview object URLs, while backend routes expect image data URL payloads.

5. Operational risk:
- No server-side env validation layer yet.
- No observability/error taxonomy in current repo.

## 8) Recommended architecture direction

MVP direction:
- Keep current UI components and replace mock orchestration in `app/page.tsx` with real API calls.
- Import/adapt reference backend modules for `analyze` and `generate`.
- Add a canonical typed schema layer to map backend analysis -> dynamic edit controls.
- Implement provider abstraction early, even if only one provider is active at first.
- Use Cloudflare R2 through server-side upload utility first, then optimize to signed direct uploads.

Guiding principle:
- Incremental integration over rewrite. Preserve current UI structure and progressively wire backend capabilities.

