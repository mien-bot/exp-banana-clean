# IMPLEMENTATION PLAN

Last updated: 2026-03-12
Scope: Nanobanana-style image-to-image architecture/design editing website

## Guiding decisions

1. Preserve existing frontend UX and panel flow.
2. Add backend capabilities in phases; do not rewrite all at once.
3. Use a provider-agnostic service contract from the start.
4. Keep secrets server-only and validate envs at route boundaries.
5. Ship MVP with one working generation provider, keep clean path for more.

## Architecture decisions

### Upload pipeline choice

- MVP recommendation: backend-mediated upload first.
  - Browser sends original image to backend endpoint (multipart/form-data).
  - Backend validates mime/size, stores original to R2, returns `assetId` and preview URL.
  - Analysis/generation routes operate on R2 object or normalized image bytes.
- Future optimization: signed direct-to-R2 upload for larger scale.

Why:
- Simplest path for validation, abuse control, and consistent metadata.
- Easier to enforce file constraints and naming policies.

### Storage approach

- Originals: private or signed access.
- Generated outputs: public CDN URL if acceptable, otherwise signed fetch.
- Analysis + prompt metadata: DB + optional JSON sidecar in R2.

### Service separation

- `analysis service`: image -> structured analysis schema.
- `control-schema service`: analysis -> dynamic UI controls.
- `generation service`: source + control selections + prompt + provider/model -> output image.
- `provider adapter layer`: maps normalized request to provider-specific payloads.

## Milestones

## Phase 0 - Repo audit closure and baseline hygiene

Objective:
- Remove immediate blockers before backend wiring.

Files likely to change:
- `.gitignore`
- `package.json`
- `next.config.mjs`
- `app/layout.tsx`
- `.env.example` (new)

Backend tasks:
- Add central env requirements map for analysis/generation/storage routes.

Frontend tasks:
- Make font strategy resilient in restricted build environments (local fallback or self-host).

Test tasks:
- `npm run lint`, `npx tsc --noEmit`, `npm run build`.

Risks/blockers:
- Build may still fail in offline sandbox if remote font dependency remains.

Suggested order:
- Do this first.

## Phase 1 - Backend foundation import/adaptation

Objective:
- Establish working API skeleton and backend utilities.

Files likely to change:
- `app/api/analyze/route.ts` (new)
- `app/api/generate/route.ts` (new)
- `app/api/projects/route.ts` (new)
- `app/api/projects/[id]/route.ts` (new)
- `app/api/usage/route.ts` (new)
- `lib/analysis.ts` (new)
- `lib/request-guards.ts` (new)
- `lib/session.ts` (new)
- `lib/rate-limit.ts` (new)
- `lib/usage-meter.ts` (new)
- `lib/analysis-cache.ts` (new)
- `lib/storage.ts` (new)
- `lib/db.ts` (new)
- `lib/redis.ts` (new)
- `db/schema.ts` (new)

Backend tasks:
- Import and adapt reference backend modules.
- Normalize model names/config constants for current product.
- Ensure non-DB mode still works without `POSTGRES_URL`.

Frontend tasks:
- None beyond route contract alignment review.

Test tasks:
- Route smoke calls with minimal payloads.
- Validate meaningful error responses for missing envs.

Risks/blockers:
- Dependency additions required: `@aws-sdk/client-s3`, `@vercel/blob`, `@vercel/postgres`.

Suggested order:
- Immediately after Phase 0.

## Phase 2 - Upload pipeline implementation

Objective:
- Replace preview-only upload with validated server ingestion + asset identity.

Files likely to change:
- `app/api/uploads/original/route.ts` (new)
- `lib/storage.ts`
- `components/banana-studio/upload-panel.tsx`
- `app/page.tsx`

Backend tasks:
- Accept multipart upload.
- Validate type/size.
- Store original in R2 with deterministic key pattern.
- Return `assetId`, `sourceKey`, `previewUrl`.

Frontend tasks:
- Keep drag/drop UX.
- Track both local preview and backend `sourceKey`.

Test tasks:
- Upload happy path + invalid file + oversize + wrong mime.

Risks/blockers:
- Browser memory spikes if large images are base64 encoded on client.

Suggested order:
- Before live analysis wiring.

## Phase 3 - Analysis endpoint wiring

Objective:
- Wire real AI analysis into existing panel flow.

Files likely to change:
- `app/page.tsx`
- `components/banana-studio/analysis-panel.tsx`
- `app/api/analyze/route.ts`
- `lib/analysis.ts`
- `lib/analysis-cache.ts`

Backend tasks:
- Accept source image reference (or data URL fallback).
- Return validated structured analysis + confidence.

Frontend tasks:
- Replace mock delay and mock JSON with API result.
- Add explicit error state and retry affordance.

Test tasks:
- Analyze success.
- Provider failure.
- Invalid schema rejection.
- Cached response path.

Risks/blockers:
- Model output drift may break strict parser without robust fallback messaging.

Suggested order:
- After upload pipeline is stable.

## Phase 4 - JSON schema extraction and dynamic controls

Objective:
- Convert analysis output into UI-driven editable fields.

Files likely to change:
- `lib/analysis-controls.ts` (new)
- `components/banana-studio/prompt-panel.tsx`
- `components/banana-studio/analysis-panel.tsx`
- `types/analysis-controls.ts` (new)

Backend tasks:
- Add optional endpoint/helper to transform analysis into control schema.

Frontend tasks:
- Render controls dynamically from schema metadata (dropdown/slider/color/etc).
- Persist selected values in typed state.

Test tasks:
- Snapshot tests for control rendering from sample schema payloads.

Risks/blockers:
- UX complexity if too many controls are shown at once.

Suggested order:
- After analysis payloads are stable.

## Phase 5 - Provider/model abstraction

Objective:
- Support model selection and provider fallback.

Files likely to change:
- `lib/providers/types.ts` (new)
- `lib/providers/registry.ts` (new)
- `lib/providers/gemini.ts` (new)
- `lib/providers/nanobanana.ts` (new placeholder or implementation)
- `lib/providers/fallback.ts` (new)
- `app/api/generate/route.ts`
- `components/banana-studio/prompt-panel.tsx` (model select UI)

Backend tasks:
- Implement common provider interface and model registry.
- Convert normalized generation request into provider payload.

Frontend tasks:
- Add model/provider selector with availability badges.

Test tasks:
- Provider adapter unit tests.
- Fallback path test when primary fails.

Risks/blockers:
- Provider feature differences (mask support, response format, limits).

Suggested order:
- Before full production generation rollout.

## Phase 6 - Generation endpoint live wiring

Objective:
- Replace simulated generation with real output generation path.

Files likely to change:
- `app/page.tsx`
- `app/api/generate/route.ts`
- `components/banana-studio/output-panel.tsx`
- `lib/prompt-builder.ts`

Backend tasks:
- Build final normalized prompt payload from:
  - source image
  - structured selections
  - freeform prompt
  - chosen provider/model
- Persist generated outputs to R2/DB where enabled.

Frontend tasks:
- Connect generate button to API.
- Keep existing visual phase indicators.
- Surface actionable errors.

Test tasks:
- End-to-end generate happy path.
- Empty prompt/invalid payload validation.

Risks/blockers:
- Cost and latency spikes without rate limits and quotas.

Suggested order:
- After provider abstraction and schema controls are functional.

## Phase 7 - History/results gallery and project timeline

Objective:
- Enable iterative workflows and prior result retrieval.

Files likely to change:
- `app/api/projects/route.ts`
- `app/api/projects/[id]/route.ts`
- `lib/client/projects.ts`
- `components/banana-studio/history-panel.tsx` (new)

Backend tasks:
- Ensure projects/analysis/generation records are linked and queryable.

Frontend tasks:
- Add timeline/gallery UI.
- Allow "reuse previous result as source".

Test tasks:
- Project create/list/detail integration tests.

Risks/blockers:
- Requires DB envs for persistence path.

Suggested order:
- After generation path is stable.

## Phase 8 - Error handling and observability

Objective:
- Standardize route errors, usage events, and debugging signal.

Files likely to change:
- `lib/errors.ts` (new)
- `app/api/*`
- `lib/db.ts`
- `lib/usage-meter.ts`

Backend tasks:
- Normalize error codes/reasons and response shape.
- Log provider latency/status and route-level usage events.

Frontend tasks:
- Human-readable error banners and retry actions.

Test tasks:
- Contract tests for common error classes.

Risks/blockers:
- Incomplete observability in no-DB mode.

Suggested order:
- Before deployment readiness.

## Phase 9 - Security cleanup and policy hardening

Objective:
- Ensure development and production setups are safe.

Files likely to change:
- `.gitignore`
- `.env.example`
- `app/api/*`
- `lib/request-guards.ts`

Backend tasks:
- Enforce strict payload validation.
- Ensure secrets never appear in responses.
- Protect `/api/usage` with token.

Frontend tasks:
- Ensure client only receives non-sensitive identifiers and URLs.

Test tasks:
- Negative tests for secret leakage and unsafe payloads.

Risks/blockers:
- Human error around local secret files.

Suggested order:
- Parallel with Phase 8.

## Phase 10 - Deployment readiness

Objective:
- Ship a stable MVP with rollback and monitoring basics.

Files likely to change:
- `README.md`
- `vercel.json` (if needed)
- `docs/` or `planning/` runbooks

Backend tasks:
- Verify env configuration matrix by environment.
- Add startup/self-test endpoint (non-sensitive) if needed.

Frontend tasks:
- Final UX polish for loading/errors and empty states.

Test tasks:
- Full regression checklist:
  - upload -> analyze -> control edit -> generate -> history

Risks/blockers:
- Provider quota/rate policy not tuned for real usage.

Suggested order:
- Final release phase.

## Acceptance criteria for MVP

- User can upload architecture/interior image and receive analysis JSON.
- UI renders editable controls derived from analysis schema.
- User can pick model/provider and generate edited image.
- Generated image can be persisted and viewed in history when persistence envs are set.
- Core flows are protected by validation, rate limits, and clear errors.

