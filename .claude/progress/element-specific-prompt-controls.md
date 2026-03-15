# Element-Specific Prompt Controls — Progress Tracker

## Overview
Per-element override controls for detected analysis elements (lighting, materials, colors, etc.) + wiring sliders/settings to actually influence prompt generation + aspect ratio selection + generation history fix + layout improvements.

---

## Steps

### Step 1: Expand prompt builder
**File:** `lib/prompt-builder.ts`
**Status:** COMPLETE
**Changes:**
- `ElementOverrides` type — excludes `style` (handled by style presets instead)
- `AspectRatio` type + `ASPECT_RATIOS` const: `'1:1' | '4:3' | '3:4' | '16:9' | '9:16'`
- `STYLE_PRESET_MAP` — maps each preset name to a detailed prompt descriptor (e.g. "Editorial Luxury" → "high-end editorial photography, luxury interiors, warm golden tones, shallow depth of field, Architectural Digest aesthetic")
- `PromptSettings` interface: `elementOverrides`, `stylizationStrength`, `materialRealism`, `promptAdherence`, `preserveGeometry`, `stylePreset`, `aspectRatio`
- `buildSliderModifiers` — graduated influence at 5 levels (0-19, 20-39, 40-59 neutral, 60-79, 80-100) for stylization and material realism
- `buildAspectRatioDirective` — descriptive ratio + orientation text per ratio
- `buildArchitecturePrompt`:
  - Style preset → full descriptor from `STYLE_PRESET_MAP`
  - Aspect ratio → prominent directive in prompt
  - `promptAdherence` ≥85: wraps user prompt with "IMPORTANT — follow closely"; <25: prefixes "optional suggestion"
  - Detected `style` category always used from analysis (not overridable — presets handle style)
  - Preserve geometry adds explicit instruction text
  - All overrides replace detected values when provided

### Step 2: Add element controls + aspect ratio to prompt panel
**File:** `components/banana-studio/prompt-panel.tsx`
**Status:** COMPLETE
**Changes:**
- `ELEMENT_CONFIG` — 5 elements (lighting, materials, color_palette, building_type, camera_angle). No `style`.
- `ASPECT_RATIO_OPTIONS` — 5 options with visual icon boxes
- `AspectRatioIcon` component — renders proportional border box per ratio
- `elementOverrides` state with reset on `analysisData` change
- `aspectRatio` state, default `'4:3'`
- "Output Proportions" section with clickable ratio buttons
- `GenerationSettings` now includes `elementOverrides` and `aspectRatio`

### Step 3: Pass settings to generate endpoint + fix history persistence
**File:** `app/page.tsx`
**Status:** COMPLETE
**Changes:**
- Request body `settings` object now includes `aspectRatio`
- **FIX:** Now sends `projectId` and `sessionId` in generate request body
- **FIX:** Creates a project via `POST /api/projects` on image upload (was never called before — `projectId` was always `undefined`, so generations were never persisted to DB)
- **FIX:** Added `historyKey` state — increments after successful generation to trigger `HistoryPanel` re-fetch
- `HistoryPanel` now receives `key={historyKey}` to force remount/refetch on new generations

### Step 4: Extract settings in generate route
**File:** `app/api/generate/route.ts`
**Status:** COMPLETE
**Changes:**
- Imports `ASPECT_RATIOS` and `AspectRatio` from prompt-builder
- `ALLOWED_OVERRIDE_KEYS` — no longer includes `'style'`
- `parsePromptSettings` validates `aspectRatio` against `ASPECT_RATIOS` array

### Step 5: Update output panel metadata
**File:** `components/banana-studio/output-panel.tsx`
**Status:** COMPLETE
**Changes:**
- Shows "Proportions" row with aspect ratio value when present
- Shows element overrides section when any are active

---

## Generation History Fix

**Root cause:** `projectId` in `page.tsx` was initialized as `undefined` and never set. The generate route at line 531 checks `if (projectId && isDatabaseConfigured() && sessionId)` before persisting — so no generation was ever saved to DB.

**Fix:** `handleImageUpload` now calls `POST /api/projects` to create a project, stores the returned `projectId`, and passes it (along with `sessionId`) in the generate request body. After successful generation, `historyKey` increments to trigger a HistoryPanel re-fetch.

---

### Step 6: Layout + element filtering improvements
**Files:** `components/banana-studio/demo-section.tsx`, `components/banana-studio/prompt-panel.tsx`, `lib/prompt-builder.ts`
**Status:** COMPLETE
**Changes:**
- **Layout:** Demo section changed from 3-col grid (Upload | Analysis | Prompt) to 2-col top row (Upload | Analysis) + full-width Prompt Controls section below — gives upload and analysis more room
- **Prompt panel layout:** Now uses 2-col top (Prompt+Presets | Element Overrides) + 3-col bottom (Proportions | Sliders | Toggle+Generate) — takes advantage of full width
- **Aspect ratio:** Added `'original'` option as default — no ratio directive added to prompt, preserves source proportions
- **Prominent elements only:** Element overrides now filtered by confidence score (≥0.4 threshold) and sorted by confidence (highest first). Shows confidence percentage badge. Only the most relevant elements per image appear, not all 5.

### Step 7: Spatial elements + aspect ratio API fix
**Files:** `lib/analysis.ts`, `app/api/analyze/route.ts`, `lib/prompt-builder.ts`, `components/banana-studio/prompt-panel.tsx`, `components/banana-studio/analysis-panel.tsx`, `app/api/generate/route.ts`
**Status:** COMPLETE
**Changes:**
- **Replaced `camera_angle` with `spatial_elements`** in element overrides — `camera_angle` still exists in analysis schema (used in prompt builder passively) but is no longer overridable
- **Added `spatial_elements` field** to `AnalysisCategories` (optional string array) — describes floors, walls, windows, ceilings, columns, fixtures etc. as "element: description"
- **Schema version bumped** to 1.1.0 so new analyses request spatial_elements
- **Analysis prompt updated** to ask Gemini for `spatial_elements` with format examples
- **Aspect ratio fix:** Previously only injected ratio text into the prompt (Gemini ignores it). Now passes `aspectRatio` directly in Gemini API `generationConfig` which actually controls output dimensions. "Original" sends no ratio param.
- **Analysis model switched** from `gemini-2.5-flash` (thinking model, slow) to `gemini-2.0-flash` (fast structured extraction)

---

## How settings influence the final prompt

| Setting | How it affects the prompt |
|---------|--------------------------|
| **Style Preset** | Mapped via `STYLE_PRESET_MAP` to ~20 words of detailed descriptors (mood, lighting, textures, aesthetic reference) |
| **Stylization Strength** | 5-level graduated: 0-19 "strictly photorealistic", 20-39 "leaning photorealism", 40-59 neutral, 60-79 "artistic flair", 80-100 "bold artistic interpretation, exaggerated forms" |
| **Material Realism** | 5-level graduated: 0-19 "flat shading, abstracted", 20-39 "simplified", 40-59 neutral, 60-79 "realistic textures", 80-100 "hyper-realistic with micro-detail, specular highlights, grain" |
| **Prompt Adherence** | Controls ordering + emphasis: ≥85 wraps prompt with "IMPORTANT", 70-84 prompt before categories, 25-69 prompt after categories, <25 prefixes "optional suggestion" |
| **Preserve Geometry** | On: "strictly preserve original geometry, proportions, spatial layout". Off: "freely reinterpret and transform form and proportions" |
| **Aspect Ratio** | Adds descriptive ratio + orientation directive (e.g. "wide cinematic 16:9 aspect ratio, panoramic horizontal composition") |
| **Element Overrides** | Replaces detected category value with user text in the prompt (e.g. `lighting: warm sunset` instead of `lighting: natural daylight`) |

---

## Verification Checklist

- [x] `npx tsc --noEmit` — no type errors
- [ ] Upload image → analysis completes → element controls appear (no "style" override)
- [ ] Aspect ratio selector renders with 5 options + visual icons
- [ ] Type overrides in element inputs → Generate → verify prompt includes overrides (check server logs)
- [ ] Adjust sliders to extremes → generate → verify graduated modifiers appear in prompt
- [ ] Change style preset → generate → verify detailed descriptor in prompt (not just preset name)
- [ ] Change aspect ratio → generate → verify ratio directive in prompt
- [ ] Set prompt adherence to 90 → generate → verify "IMPORTANT" wrapper on user prompt
- [ ] Leave all overrides empty → generate → behavior identical to previous
- [ ] Output panel shows aspect ratio + overrides in metadata
- [ ] Generation history populates after generating an image
- [ ] Clicking a history item loads that generation

---

## Files Modified
| File | What |
|------|------|
| `lib/prompt-builder.ts` | Full rewrite: override logic, graduated sliders, style preset map, aspect ratio, prompt adherence emphasis |
| `components/banana-studio/prompt-panel.tsx` | Full rewrite: element controls (no style), aspect ratio selector, expanded settings |
| `app/page.tsx` | Full rewrite: project creation on upload, projectId/sessionId in generate body, history refresh |
| `app/api/generate/route.ts` | Removed style from overrides, added aspectRatio validation |
| `components/banana-studio/output-panel.tsx` | Added proportions row + overrides in metadata |

---

## Notes for Follow-up Agents
- `ElementOverrides` intentionally excludes `style` — style is controlled via presets (mapped to detailed descriptors)
- `complexity` is skipped from overrides (numeric, not text-overridable)
- The Gemini `generateContent` API doesn't have a native aspect ratio param — it's enforced via prompt text
- Slider neutral zone is 40-59 (no modifier added) to avoid cluttering prompt at default values
- `STYLE_PRESET_MAP` is exported from `lib/prompt-builder.ts` for potential reuse
- `ASPECT_RATIOS` const is exported for validation in both client and server
- History required a project to be created first — the `POST /api/projects` endpoint existed but was never called from the frontend
- `sessionId` uses format `session-{timestamp}-{random}` which passes the `SESSION_ID_PATTERN` regex in `lib/session.ts`
