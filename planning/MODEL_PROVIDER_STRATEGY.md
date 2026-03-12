# MODEL PROVIDER STRATEGY

Last updated: 2026-03-12

## 1) Goals

- Support multiple analysis and generation providers.
- Keep frontend contracts stable while providers change.
- Make failover explicit and observable.
- Avoid provider-specific branching in UI code.

## 2) Provider buckets

Analysis bucket:
- Primary now: Google Gemini image analysis.
- Future: additional vision/scene-understanding providers.

Generation bucket:
- Primary MVP: Nanobanana-style or Gemini image editing path.
- Future: third-party render providers (including mask-based models).

Inpaint bucket:
- Optional dedicated providers for strict masked editing.

## 3) Core abstraction

```ts
export type ProviderKind = "analysis" | "generation" | "inpaint";

export interface ProviderCapabilities {
  imageToImage: boolean;
  textToImage: boolean;
  maskInpaint: boolean;
  structuredJsonInput: boolean;
  maxImageBytes?: number;
}

export interface ProviderModelRef {
  provider: string;
  model: string;
  kind: ProviderKind;
  capabilities: ProviderCapabilities;
  enabled: boolean;
}

export interface NormalizedAnalysisRequest {
  image: { mimeType: string; dataBase64: string };
  promptHint?: string;
}

export interface NormalizedGenerationRequest {
  sourceImage?: { mimeType: string; dataBase64: string };
  controlSchema?: unknown;
  selectedEdits?: Array<{ fieldId: string; value: string | number | boolean }>;
  freeformPrompt?: string;
  preservationConstraints?: string[];
  realismLevel?: number;
}

export interface NormalizedGenerationResponse {
  imageDataUrl: string;
  rawText?: string;
  usage?: { tokensIn?: number; tokensOut?: number; costUsd?: number };
}
```

## 4) Adapter contracts

```ts
export interface AnalysisProviderAdapter {
  id: string;
  analyze(input: NormalizedAnalysisRequest): Promise<unknown>;
}

export interface GenerationProviderAdapter {
  id: string;
  generate(input: NormalizedGenerationRequest): Promise<NormalizedGenerationResponse>;
}

export interface InpaintProviderAdapter {
  id: string;
  inpaint(input: NormalizedGenerationRequest & { maskDataUrl: string }): Promise<NormalizedGenerationResponse>;
}
```

## 5) Model registry config

Single source of truth:
- `config/model-registry.ts`

Example structure:

```ts
export const MODEL_REGISTRY: ProviderModelRef[] = [
  {
    provider: "gemini",
    model: "gemini-2.0-flash",
    kind: "analysis",
    capabilities: {
      imageToImage: false,
      textToImage: false,
      maskInpaint: false,
      structuredJsonInput: true
    },
    enabled: true
  },
  {
    provider: "gemini",
    model: "gemini-2.0-flash-preview-05-20",
    kind: "generation",
    capabilities: {
      imageToImage: true,
      textToImage: true,
      maskInpaint: false,
      structuredJsonInput: true
    },
    enabled: true
  }
];
```

## 6) Request transformation layer

Recommended pipeline:
1. UI state -> `selectedEdits` + `freeformPrompt`.
2. Prompt builder converts structured edits to deterministic instruction lines.
3. Normalized request object created for generation.
4. Provider adapter converts normalized request to provider payload.
5. Provider response normalized back to common response.

Keep provider-specific prompt templates inside adapter modules only.

## 7) Fallback behavior

Fallback policy:
- Try requested provider/model.
- If retryable failure (timeout, 5xx, quota-transient), try fallback in same bucket.
- If no fallback available, return stable error code and user-facing message.

Suggested implementation:
- `lib/providers/fallback.ts`
- Route-level policy map:
  - analysis: `gemini -> none`
  - generation: `primary_generation_provider -> secondary_generation_provider`

## 8) Error taxonomy

Use consistent response codes:
- `provider_unavailable`
- `provider_invalid_response`
- `provider_quota_exceeded`
- `request_validation_failed`
- `storage_persist_failed`

Expose only safe metadata to client:
- provider id
- model id
- retryable boolean
- request id

## 9) Observability and metrics

Track for each provider call:
- latency ms
- status code
- request size
- token usage when available
- fallback invoked yes/no
- final outcome

Persist in usage events table when DB is configured; log to server console in dev fallback.

## 10) MVP recommendation

MVP path:
1. Use Gemini for analysis.
2. Use one generation provider end-to-end.
3. Keep adapter interface even with one active provider.
4. Add second generation provider only after stable baseline tests.

