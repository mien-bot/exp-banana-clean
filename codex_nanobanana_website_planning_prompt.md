# Codex Planning Prompt — Nanobanana / Image-to-Image Website Build

You are my senior full-stack architect and implementation planner. Your job is **not** to immediately rewrite the whole app blindly. Your first job is to inspect the existing project, understand what frontend already exists, identify what backend utilities/secrets/configs are already present, test feasibility safely, and then produce a phased implementation plan with concrete tasks.

## Project context

- The frontend folder already exists.
- You should inspect and reference backend-related files in this folder:
  - `C:\Users\Ian Liu\Documents\Projects\nanobanana-web`
- The folder may already contain:
  - frontend code
  - backend experiments or utilities
  - secret/config files for testing feasibility
  - a Google AI Studio API key
  - Cloudflare R2 bucket credentials/config
- You may use the existing secrets/configs **only for local feasibility validation and wiring verification**. Do **not** expose secrets in logs, commits, summaries, screenshots, markdown, or output files.

## Product goal

I want to build a website that supports **image-to-image AI generation** for architectural / design image editing.

### Core flow
1. User uploads an image.
2. The system analyzes the image with an AI model.
3. The system produces a structured JSON description of editable attributes in the image.
4. The UI converts those JSON attributes into controlled selections / editable options.
5. The user can change specific things directly, such as:
   - floor material
   - window style
   - window color
   - wall color
   - facade tone
   - lighting mood
   - furniture style
   - landscape elements
   - other architecture-specific attributes discovered from the image
6. The user can also type a prompt for extra instructions.
7. The user can select which AI rendering / generation model to use.
8. The system generates a new image based on:
   - original uploaded image
   - structured JSON analysis
   - controlled user selections
   - freeform user prompt
   - chosen rendering model

## High-level product requirements

Build a plan for a flexible architecture where the app can support:
- Nanobanana or similar image editing / generation providers
- More than one rendering model / provider
- Structured JSON-based edit controls
- Future expansion for more advanced image understanding
- Future expansion for 3D / model upload workflows

## Your responsibilities

You must do this in stages.

### Stage 1 — Inspect the project
- Audit the repository structure.
- Identify what already exists in the frontend.
- Identify whether backend code already exists.
- Identify framework(s) in use:
  - Next.js / React / Vite / Node / serverless / API routes / etc.
- Find environment variable usage and config patterns.
- Detect whether Google AI Studio and Cloudflare R2 are already partially wired.
- Detect whether there are upload components, image preview components, API routes, storage utilities, or prompt forms already present.
- Summarize reusable files and missing pieces.

### Stage 2 — Feasibility and architecture evaluation
Determine the best architecture for this feature.

Evaluate:
- How image upload should work
- Whether upload should go directly to R2 or pass through backend first
- How to store originals, generated outputs, and intermediate JSON metadata
- How to organize API routes / server actions / backend services
- How to separate:
  - image analysis
  - JSON schema generation
  - controlled edit UI generation
  - model selection
  - final generation
- How to make the system provider-agnostic so I can switch between Nanobanana and other APIs later

### Stage 3 — JSON editing schema design
Design a JSON schema for extracted image-edit attributes.

The schema should support:
- category groups
- editable fields
- allowed values where possible
- confidence score
- whether a field should be shown as:
  - dropdown
  - color picker
  - slider
  - toggle
  - text input
- whether a field is safe for direct control
- whether a field should remain prompt-only

Create an example schema for architecture/interior imagery, including fields like:
- flooring
- wall finish
- window frame type
- frame color
- facade material
- roof tone
- lighting warmth
- furniture style
- landscaping density
- realism level

Also propose:
- a TypeScript type/interface for this schema
- validation strategy using Zod or equivalent
- how the UI should render controls dynamically from the JSON

### Stage 4 — Multi-model generation design
Plan a model-selection system that allows the user to choose among multiple providers/models.

Design:
- an abstraction layer for providers
- a common request format
- a transformation layer that converts UI + JSON selections into provider-specific prompts/payloads
- a model registry config
- fallback behavior when one provider fails

Possible provider buckets:
- Nanobanana-style image editing provider
- Google AI Studio / Gemini-based analysis
- future third-party image generation APIs

### Stage 5 — Cloudflare R2 storage design
Plan how Cloudflare R2 should be used for:
- uploaded originals
- analyzed image snapshots
- generated outputs
- optional JSON metadata files
- caching or history

Include:
- recommended folder/key structure
- signed upload vs server upload recommendation
- public/private access pattern
- security considerations
- cost-awareness and cleanup strategy

### Stage 6 — Security and secret handling
You may inspect the secrets/config locally for feasibility, but you must:
- never print secret values
- never copy secrets into markdown or code comments
- never hardcode secrets into source
- redact secret values in all outputs

Explain:
- which env vars are required
- which are optional
- which ones appear missing
- whether the current project setup is safe enough for development

### Stage 7 — Build plan
Produce a practical implementation roadmap with phases.

For each phase include:
- objective
- files likely to change
- backend tasks
- frontend tasks
- test tasks
- risks / blockers
- suggested order

The roadmap should break the project into manageable milestones such as:
1. Repo audit and architecture decision
2. Upload pipeline
3. R2 integration
4. Image analysis endpoint
5. JSON schema extraction
6. Dynamic edit controls UI
7. Provider/model abstraction
8. Image generation endpoint
9. History/results gallery
10. Error handling and observability
11. Security cleanup
12. Deployment readiness

## Output format requirements

Create these deliverables:

### Deliverable A — `PROJECT_AUDIT.md`
A clean audit of the current repo with:
- stack detected
- what exists already
- what is missing
- notable files/folders
- risks
- recommended architecture direction

### Deliverable B — `IMPLEMENTATION_PLAN.md`
A phased plan with detailed milestones, dependencies, and acceptance criteria.

### Deliverable C — `JSON_SCHEMA_PROPOSAL.md`
A detailed schema proposal with example JSON, TypeScript types, and UI rendering logic suggestions.

### Deliverable D — `MODEL_PROVIDER_STRATEGY.md`
A provider abstraction plan for multi-model image generation.

### Deliverable E — `TASK_QUEUE.md`
A checklist-style execution backlog ordered from highest priority to lowest, with small actionable tasks.

If it is more useful, you may also create a dedicated skill/spec file such as:
- `skill_image_editing_architecture.md`
or a codex workflow spec that breaks work into steps.

## Constraints

- Do not destroy or overwrite existing frontend work.
- Reuse what already exists whenever reasonable.
- Prefer incremental implementation over full rewrites.
- Keep the architecture simple enough for a working MVP.
- Keep future multi-provider support in mind.
- Assume the site is primarily an architecture/design rendering workflow.
- Be explicit about uncertainty whenever an API/provider capability is unknown.
- If Nanobanana is not directly available or reliable, propose a compatible fallback architecture.

## Working style

- First inspect, then plan, then suggest implementation.
- Be opinionated and practical.
- When unsure, propose the safest MVP path.
- Prefer TypeScript-first patterns if the repo supports them.
- Prefer maintainable folder structures and clear interfaces.
- Think like a technical lead preparing the repo for step-by-step execution.

## Final instruction

Start by scanning the repository and summarizing findings. Then generate the markdown planning files in the repo root or a `/planning` folder. Do not expose secrets. Redact all sensitive values. Make each document detailed enough that the project can be executed step by step with Codex in later passes.
