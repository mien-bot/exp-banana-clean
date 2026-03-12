# JSON SCHEMA PROPOSAL

Last updated: 2026-03-12
Domain focus: architecture/interior image editing

## 1) Schema goals

The analysis output must be both machine-safe and UI-renderable.

Requirements:
- Group fields by category.
- Include confidence per field.
- Mark whether field is safe for direct control.
- Define UI control type for each field.
- Allow model/provider-specific hints without coupling UI to a provider.

## 2) Proposed schema shape

```json
{
  "schemaVersion": "2.0.0",
  "imageContext": {
    "sceneType": "interior",
    "summary": "modern living room with oak flooring and black window frames",
    "styleTags": ["modern", "minimal", "natural light"]
  },
  "groups": [
    {
      "id": "surfaces",
      "label": "Surfaces",
      "fields": [
        {
          "id": "flooring.material",
          "label": "Floor Material",
          "valueType": "enum",
          "currentValue": "oak_wood",
          "allowedValues": [
            { "value": "oak_wood", "label": "Oak Wood" },
            { "value": "travertine", "label": "Travertine" },
            { "value": "polished_concrete", "label": "Polished Concrete" }
          ],
          "ui": { "control": "dropdown" },
          "editable": true,
          "safeDirectControl": true,
          "promptOnly": false,
          "confidence": 0.92
        },
        {
          "id": "wall.finish",
          "label": "Wall Finish",
          "valueType": "enum",
          "currentValue": "paint_matte",
          "allowedValues": [
            { "value": "paint_matte", "label": "Matte Paint" },
            { "value": "limewash", "label": "Limewash" },
            { "value": "microcement", "label": "Microcement" }
          ],
          "ui": { "control": "dropdown" },
          "editable": true,
          "safeDirectControl": true,
          "promptOnly": false,
          "confidence": 0.87
        }
      ]
    },
    {
      "id": "openings",
      "label": "Windows and Openings",
      "fields": [
        {
          "id": "window.frameType",
          "label": "Window Frame Type",
          "valueType": "enum",
          "currentValue": "slim_aluminum",
          "allowedValues": [
            { "value": "slim_aluminum", "label": "Slim Aluminum" },
            { "value": "wood_clad", "label": "Wood Clad" },
            { "value": "steel_grid", "label": "Steel Grid" }
          ],
          "ui": { "control": "dropdown" },
          "editable": true,
          "safeDirectControl": true,
          "promptOnly": false,
          "confidence": 0.81
        },
        {
          "id": "window.frameColor",
          "label": "Window Frame Color",
          "valueType": "color",
          "currentValue": "#2B2B2B",
          "ui": { "control": "color-picker" },
          "editable": true,
          "safeDirectControl": true,
          "promptOnly": false,
          "confidence": 0.79
        }
      ]
    },
    {
      "id": "exterior",
      "label": "Facade and Roof",
      "fields": [
        {
          "id": "facade.material",
          "label": "Facade Material",
          "valueType": "enum",
          "currentValue": "stucco",
          "allowedValues": [
            { "value": "stucco", "label": "Stucco" },
            { "value": "brick", "label": "Brick" },
            { "value": "timber_cladding", "label": "Timber Cladding" }
          ],
          "ui": { "control": "dropdown" },
          "editable": true,
          "safeDirectControl": true,
          "promptOnly": false,
          "confidence": 0.74
        },
        {
          "id": "roof.tone",
          "label": "Roof Tone",
          "valueType": "number",
          "currentValue": 48,
          "ui": { "control": "slider", "min": 0, "max": 100, "step": 1, "unit": "%" },
          "editable": true,
          "safeDirectControl": true,
          "promptOnly": false,
          "confidence": 0.63
        }
      ]
    },
    {
      "id": "mood_and_style",
      "label": "Mood and Style",
      "fields": [
        {
          "id": "lighting.warmth",
          "label": "Lighting Warmth",
          "valueType": "number",
          "currentValue": 60,
          "ui": { "control": "slider", "min": 0, "max": 100, "step": 1, "unit": "%" },
          "editable": true,
          "safeDirectControl": true,
          "promptOnly": false,
          "confidence": 0.88
        },
        {
          "id": "furniture.style",
          "label": "Furniture Style",
          "valueType": "enum",
          "currentValue": "contemporary",
          "allowedValues": [
            { "value": "contemporary", "label": "Contemporary" },
            { "value": "scandinavian", "label": "Scandinavian" },
            { "value": "industrial", "label": "Industrial" }
          ],
          "ui": { "control": "dropdown" },
          "editable": true,
          "safeDirectControl": true,
          "promptOnly": false,
          "confidence": 0.9
        },
        {
          "id": "landscape.density",
          "label": "Landscaping Density",
          "valueType": "number",
          "currentValue": 35,
          "ui": { "control": "slider", "min": 0, "max": 100, "step": 1, "unit": "%" },
          "editable": true,
          "safeDirectControl": true,
          "promptOnly": false,
          "confidence": 0.7
        },
        {
          "id": "render.realismLevel",
          "label": "Realism Level",
          "valueType": "number",
          "currentValue": 85,
          "ui": { "control": "slider", "min": 0, "max": 100, "step": 1, "unit": "%" },
          "editable": true,
          "safeDirectControl": true,
          "promptOnly": false,
          "confidence": 0.95
        }
      ]
    }
  ],
  "nonEditableInsights": [
    {
      "id": "camera.perspective",
      "label": "Perspective",
      "value": "eye-level wide angle",
      "promptOnly": true,
      "confidence": 0.86
    }
  ],
  "preservationConstraints": [
    "Preserve camera perspective and room geometry",
    "Keep object layout stable unless explicitly selected"
  ]
}
```

## 3) TypeScript types

```ts
export type FieldValueType = "enum" | "color" | "number" | "boolean" | "string";
export type UIControlType = "dropdown" | "color-picker" | "slider" | "toggle" | "text";

export interface AllowedValueOption {
  value: string;
  label: string;
}

export interface FieldUIConfig {
  control: UIControlType;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  placeholder?: string;
}

export interface EditableField {
  id: string;
  label: string;
  valueType: FieldValueType;
  currentValue: string | number | boolean;
  allowedValues?: AllowedValueOption[];
  ui: FieldUIConfig;
  editable: boolean;
  safeDirectControl: boolean;
  promptOnly: boolean;
  confidence: number;
}

export interface EditableGroup {
  id: string;
  label: string;
  fields: EditableField[];
}

export interface NonEditableInsight {
  id: string;
  label: string;
  value: string;
  promptOnly: true;
  confidence: number;
}

export interface AnalysisControlSchema {
  schemaVersion: string;
  imageContext: {
    sceneType: "interior" | "exterior" | "mixed" | "unknown";
    summary: string;
    styleTags: string[];
  };
  groups: EditableGroup[];
  nonEditableInsights: NonEditableInsight[];
  preservationConstraints: string[];
}
```

## 4) Zod validation strategy

Recommended:
- Parse external/provider output with strict Zod schema.
- Run a second pass with business rules:
  - confidence in range [0,1]
  - slider bounds valid (`min <= current <= max`)
  - enum fields must have `allowedValues`
- Reject invalid payloads with clear route error.
- Store validated schema only (never raw provider text as trusted state).

Suggested modules:
- `lib/schemas/analysis-control.ts`
- `lib/schemas/analysis-control.test.ts`

## 5) UI rendering strategy

Render from schema, not hardcoded field lists.

Algorithm:
1. Iterate `groups` in order.
2. For each field:
  - Skip if `editable` is false.
  - If `promptOnly` true, show as read-only hint.
  - Switch on `ui.control`:
    - `dropdown` -> select component
    - `color-picker` -> hex + swatch
    - `slider` -> slider with unit
    - `toggle` -> boolean switch
    - `text` -> bounded input
3. Disable controls for low confidence fields (< threshold, e.g. `0.55`) or mark as "verify by prompt".
4. Build normalized `selectedEdits` payload from changed fields only.

## 6) How schema feeds generation

Generation input should include:
- `sourceImageRef` (R2 key or data URL fallback)
- `analysisControlSchema`
- `selectedEdits` (field id + new value)
- `freeformPrompt`
- `preservationConstraints`
- `providerModelSelection`

This enables deterministic edit instructions plus freeform guidance.

