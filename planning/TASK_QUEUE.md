# TASK QUEUE

Last updated: 2026-03-12
Format: highest priority first, small actionable tasks

## P0 - Safety and baseline

- [ ] Add `.secrets.local` to `.gitignore`.
- [ ] Create `.env.example` with required/optional vars and comments.
- [ ] Install/configure `eslint` or remove broken lint script.
- [ ] Remove `typescript.ignoreBuildErrors` from `next.config.mjs` after fixing errors.
- [ ] Make font loading build-safe in restricted/offline environments.

## P1 - Backend skeleton and dependencies

- [ ] Add backend deps: `@aws-sdk/client-s3`, `@vercel/blob`, `@vercel/postgres`.
- [ ] Copy/adapt `lib/request-guards.ts`, `lib/session.ts`, `lib/redis.ts`, `lib/rate-limit.ts`.
- [ ] Copy/adapt `lib/usage-meter.ts`, `lib/analysis-cache.ts`, `lib/storage.ts`, `lib/db.ts`.
- [ ] Add `db/schema.ts`.
- [ ] Add API routes: `/api/analyze`, `/api/generate`, `/api/projects`, `/api/projects/[id]`, `/api/usage`.
- [ ] Run typecheck after each route addition.

## P2 - Upload and source image identity

- [ ] Add `/api/uploads/original` route (multipart upload validation + R2 store).
- [ ] Return `assetId`, `sourceKey`, preview URL.
- [ ] Update upload panel to keep source metadata (not only local object URL).
- [ ] Add size/type validation UI messages.

## P3 - Live analysis integration

- [ ] Replace mock analyze flow in `app/page.tsx` with real `/api/analyze` call.
- [ ] Add loading/error/retry states for analysis.
- [ ] Add mapper from provider analysis shape to UI rendering shape.
- [ ] Verify parser failures return user-safe messages.

## P4 - JSON control schema and dynamic controls

- [ ] Add canonical control schema type + Zod validator.
- [ ] Implement analysis-to-control-schema transformation utility.
- [ ] Refactor `PromptPanel` to render controls from schema metadata.
- [ ] Persist user-selected edits as typed payload.

## P5 - Provider/model abstraction

- [ ] Add provider interfaces and model registry.
- [ ] Implement first analysis adapter (`gemini`).
- [ ] Implement first generation adapter (`primary`).
- [ ] Add provider/model selector UI.
- [ ] Add fallback policy service.

## P6 - Live generation integration

- [ ] Replace simulated generate flow in `app/page.tsx` with `/api/generate`.
- [ ] Build normalized generation payload from controls + prompt + source.
- [ ] Keep current generation phase UI and bind to real request lifecycle.
- [ ] Persist generated images through storage layer when enabled.

## P7 - History and project timeline

- [ ] Wire `/api/projects` and `/api/projects/[id]` to frontend client helper.
- [ ] Add minimal history list/gallery UI.
- [ ] Enable "reuse generated image as next source" action.

## P8 - Observability and hardening

- [ ] Standardize route error codes and response shape.
- [ ] Protect `/api/usage` with `USAGE_API_TOKEN`.
- [ ] Add usage and provider failure instrumentation.
- [ ] Add payload abuse guards and request caps.

## P9 - Tests

- [ ] Unit tests: schema parsing, prompt assembly, provider payload transforms.
- [ ] Integration tests: upload -> analyze -> generate happy path.
- [ ] Integration tests: provider error paths and fallback behavior.
- [ ] Regression checks for history retrieval and persistence.

## P10 - Deployment readiness

- [ ] Final env var matrix check (dev/staging/prod).
- [ ] Verify R2 delivery URL and CORS behavior.
- [ ] Add release checklist and rollback notes.
- [ ] Run final end-to-end smoke test.

