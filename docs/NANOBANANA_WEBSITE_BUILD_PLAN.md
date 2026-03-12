# NanoBanana Website Build Plan

Last updated: 2026-03-12
Project path: `C:\Users\Ian Liu\Documents\Projects\b_h1Uj0Y91wAn-1773216867721`
Reference backend: `C:\Users\Ian Liu\Documents\Projects\nanobanana-web`

## Goal
Build a production-ready image editing website that:
1. Uploads an image.
2. Analyzes it into structured JSON categories.
3. Converts categories into line-by-line adjustment prompts.
4. Runs high-retention image-to-image rendering.
5. Supports future in-place masked edits (user paints area to change while preserving the rest).

## What Was Studied
### Current website (`b_h1Uj0Y91wAn-1773216867721`)
- UI is complete and polished, but backend is mock/demo-only.
- `app/page.tsx` currently simulates:
  - image upload progress,
  - analysis delay,
  - generation phases,
  - static transformed output.
- Existing component flow is usable for real API wiring:
  - `UploadPanel` -> `AnalysisPanel` -> `PromptPanel` -> `OutputPanel`.

### Backend reference copied from `nanobanana-web`
The following backend architecture is proven and should be reused:
- API routes:
  - `app/api/analyze/route.ts`
  - `app/api/generate/route.ts`
  - `app/api/projects/route.ts`
  - `app/api/projects/[id]/route.ts`
  - `app/api/usage/route.ts`
- Core libs:
  - `lib/analysis.ts` (schema parsing/validation)
  - `lib/prompt-builder.ts` (prompt assembly)
  - `lib/request-guards.ts` (image payload checks, identity extraction)
  - `lib/session.ts` (session id normalization/resolution)
  - `lib/rate-limit.ts` + `lib/usage-meter.ts` (caps/quotas)
  - `lib/analysis-cache.ts` (cache repeated analysis)
  - `lib/storage.ts` (R2/Vercel Blob upload abstraction)
  - `lib/db.ts` + `db/schema.ts` (project, analysis, generation, usage persistence)

## `.secrets.local` Utilization Plan
Detected secret keys (names only, values intentionally not copied):
- `GOOGLE_API_KEY`
- `R2_ACCOUNT_ID`
- `R2_ACCESS_KEY_ID`
- `R2_SECRET_ACCESS_KEY`
- `R2_BUCKET`
- `R2_PUBLIC_BASE_URL`

How they map to build steps:
- `GOOGLE_API_KEY`: required for `/api/analyze` + `/api/generate` Gemini calls.
- `R2_*`: required for persistent generated image storage in `/api/generate` and `/api/inpaint`.

Missing (add later for full production):
- `POSTGRES_URL` (project/history persistence)
- `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` (durable rate limits/cache/usage counters)
- `USAGE_API_TOKEN` (protect usage endpoint)
- optional `BLOB_READ_WRITE_TOKEN` fallback storage

Security rules:
- Keep `.secrets.local` gitignored.
- Never log secret values in API responses.
- Prefer server-only env access; no client exposure.

## Provider Recommendation (Current, Verified)
Primary provider: Gemini Nano Banana image models (best fit with your existing key and current backend pattern).
- Official docs confirm conversational image editing and semantic inpainting prompts.
- High-fidelity detail preservation patterns are documented.

Secondary provider for explicit mask-controlled edits: fal.ai inpainting endpoint.
- Supports `image_url`, `mask_url`, `strength`, and inpainting-focused controls.
- Good for strict "edit only painted region" behavior.

Recommended strategy:
1. Ship v1 on Gemini first (you already have key + working backend pattern).
2. Add provider adapter interface.
3. Implement mask mode with fal.ai as a selectable backend for tighter local edits.

## Target Architecture
### Frontend
- Keep existing banana-studio UI and replace mock logic in `app/page.tsx` with real API calls.
- Add `MaskEditorCanvas` component:
  - brush paint / erase,
  - adjustable brush size,
  - export alpha mask as PNG data URL.
- Extend `PromptPanel`:
  - category-specific prompt lines,
  - region-level toggles,
  - preservation strength slider.

### Backend
- `POST /api/analyze`
  - input: `{ image, sessionId?, projectId? }`
  - output: validated analysis JSON + confidence + optional `analysisId`.
- `POST /api/generate`
  - input: `{ image, prompt, analysis?, sessionId?, projectId?, analysisId? }`
  - output: `imageUrl`, prompt used, optional persistence ids.
- `POST /api/inpaint` (new)
  - input: `{ image, mask, prompt, sessionId?, projectId?, analysisId?, provider? }`
  - output: edited `imageUrl` + metadata.
- `GET/POST /api/projects`, `GET /api/projects/[id]`, `GET /api/usage`
  - reuse from reference backend.

## Step-by-Step Implementation Plan

### Phase 0: Bootstrap and safety setup
Why: avoid breaking current UI while introducing backend.
Steps:
1. Create feature branch.
2. Add docs + progress tracker.
3. Add `.env.example` aligned with required vars.
4. Add startup validation for required envs per endpoint.
Done when:
- project starts with clear warnings for missing optional services.

### Phase 1: Copy backend foundation from `nanobanana-web`
Why: fastest path to a reliable baseline.
Steps:
1. Copy/adapt these files into this repo:
   - `app/api/analyze/route.ts`
   - `app/api/generate/route.ts`
   - `app/api/projects/route.ts`
   - `app/api/projects/[id]/route.ts`
   - `app/api/usage/route.ts`
   - `lib/analysis.ts`
   - `lib/prompt-builder.ts`
   - `lib/request-guards.ts`
   - `lib/session.ts`
   - `lib/rate-limit.ts`
   - `lib/usage-meter.ts`
   - `lib/analysis-cache.ts`
   - `lib/storage.ts`
   - `lib/db.ts`
   - `db/schema.ts`
   - `lib/client/projects.ts`
2. Install required dependencies from reference project (`@vercel/postgres`, `@vercel/blob`, `@aws-sdk/client-s3` as needed).
3. Keep import aliases and TS config aligned.
Done when:
- API routes compile and run locally.

### Phase 2: Replace mock UI behavior with live API wiring
Why: current page is simulation-only.
Steps:
1. Update `app/page.tsx`:
   - call `/api/analyze` after upload,
   - call `/api/generate` on Generate click.
2. Handle API errors in UI.
3. Keep visual generation phases but connect them to real request lifecycle.
Done when:
- uploading + generating produce real model output.

### Phase 3: Structured analysis JSON and category extraction
Why: your workflow depends on category-driven edits.
Steps:
1. Reuse `lib/analysis.ts` schema validator.
2. Extend categories to include fields needed for your domain (if required):
   - geometry anchors,
   - protected elements,
   - editable regions confidence.
3. Reject invalid model JSON early and return friendly errors.
Done when:
- every analysis response is schema-valid and render-safe.

### Phase 4: Line-by-line prompt generation engine
Why: you want category-based specific adjustment prompts.
Steps:
1. Add `lib/prompt-lines.ts` (new):
   - input: analysis categories + user intent + selected regions.
   - output: ordered prompt lines (one rule per line).
2. Build deterministic ordering:
   - preservation constraints first,
   - structural constraints second,
   - style/material/lighting edits next,
   - quality constraints last.
3. Inject generated lines into `buildArchitecturePrompt`.
Done when:
- prompt output is reproducible and auditable line-by-line.

### Phase 5: High-retention image-to-image tuning
Why: your core requirement is keeping existing elements intact.
Steps:
1. Add strict preservation prompt segment:
   - preserve geometry, perspective, object placement, scale, and camera.
2. For Gemini mode:
   - use semantic inpainting phrasing with explicit “change only X, keep everything else unchanged.”
3. For fallback explicit-mask provider:
   - use `strength` defaults favoring retention (start ~0.25 to 0.45 for conservative edits; test).
4. Add “retention mode” presets in UI:
   - `strict`, `balanced`, `creative`.
Done when:
- side-by-side outputs keep key original structure consistently.

### Phase 6: Add mask painting UI for in-place edits
Why: required “colored area edits only.”
Steps:
1. Create `components/banana-studio/mask-editor-canvas.tsx`.
2. Overlay canvas on uploaded image.
3. Support:
   - draw/erase,
   - opacity preview,
   - clear mask,
   - export PNG mask same dimensions as source image.
4. Surface selected region hint in prompt panel.
Done when:
- user can paint target region and submit mask payload.

### Phase 7: Implement `/api/inpaint` route (new)
Why: separates region edits from full-image transforms.
Steps:
1. Add `app/api/inpaint/route.ts`.
2. Validate:
   - base image data URL,
   - mask data URL dimensions match source,
   - prompt length and safety checks.
3. Introduce provider adapter interface:
   - `renderWithGeminiEdit(...)`
   - `renderWithFalInpaint(...)`
4. Persist outputs via existing storage abstraction.
Done when:
- masked region edits are isolated and rest of image stays mostly unchanged.

### Phase 8: Persistence and project timeline
Why: required for iterative workflows.
Steps:
1. Reuse `projects`, `analyses`, `generations` tables.
2. Add optional `edit_mode` metadata (`generate` vs `inpaint`).
3. Add timeline UI controls:
   - load previous analysis,
   - branch from prior generation,
   - re-run with adjusted prompt lines.
Done when:
- each iteration is traceable and reloadable.

### Phase 9: Guardrails, rate limits, and usage visibility
Why: cost and abuse control.
Steps:
1. Keep per-minute limits from reference backend.
2. Keep daily caps global + per-identity.
3. Enable Redis-backed counters in production.
4. Keep `/api/usage` protected via token.
Done when:
- API denies abusive traffic and exposes daily counters safely.

### Phase 10: Testing and quality gates
Why: prevent regressions while adding complex edit paths.
Steps:
1. Unit tests:
   - schema parsing,
   - prompt line builder,
   - mask validation.
2. Integration tests:
   - analyze/generate happy path,
   - inpaint strict-region path,
   - storage persistence.
3. Visual QA checklist:
   - retention score (manual rubric),
   - mask bleed checks,
   - failure fallback UX.
Done when:
- all critical paths pass before deploy.

### Phase 11: Deployment and operations
Why: make the system production-safe.
Steps:
1. Configure env vars in hosting (Vercel recommended).
2. Configure R2 public delivery domain.
3. Enable monitoring:
   - route-level latency,
   - provider failure rate,
   - daily usage caps.
4. Add incident fallback:
   - if provider fails, return actionable UI error with retry guidance.
Done when:
- stable production deploy with observability.

## API Contracts (Planned)
### `POST /api/analyze`
Request:
```json
{
  "image": "data:image/png;base64,...",
  "sessionId": "optional-session-id",
  "projectId": "optional-project-id"
}
```

### `POST /api/generate`
Request:
```json
{
  "image": "data:image/png;base64,...",
  "prompt": "user instruction",
  "analysis": {},
  "analysisId": "optional",
  "sessionId": "optional",
  "projectId": "optional"
}
```

### `POST /api/inpaint`
Request:
```json
{
  "image": "data:image/png;base64,...",
  "mask": "data:image/png;base64,...",
  "prompt": "change only selected area...",
  "provider": "gemini|fal",
  "analysisId": "optional",
  "sessionId": "optional",
  "projectId": "optional"
}
```

## Detailed Prompt Strategy
Prompt should always be assembled in this order:
1. Preservation line:
   - "Keep all non-target areas unchanged, preserve geometry, perspective, and lighting continuity."
2. Target edit line:
   - "Edit only: [region list from analysis or mask]."
3. Category-derived lines:
   - style
   - materials
   - lighting
   - camera
   - color palette
4. Quality line:
   - "Photorealistic, consistent shadows, no artifacts, no duplicate structures."
5. Negative constraints:
   - "Do not alter background composition outside target."

## Risks and Mitigations
- Risk: model edits too much globally.
  - Mitigation: strict preservation prefix + lower strength + masked inpaint path.
- Risk: category extraction drift.
  - Mitigation: hard schema validation + fallback safe defaults.
- Risk: storage or DB unavailable.
  - Mitigation: graceful non-persistent mode (already supported by reference architecture).
- Risk: secret leakage.
  - Mitigation: never print keys; server-only env use; key rotation policy.

## Verified External References
- Gemini image generation/editing (Nano Banana docs): https://ai.google.dev/gemini-api/docs/image-generation
- fal.ai FLUX inpainting schema (mask + strength): https://fal.ai/models/fal-ai/flux-general/inpainting/api
