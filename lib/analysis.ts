export const ANALYSIS_SCHEMA_VERSION = '1.1.0';

export const ANALYSIS_CONFIDENCE_KEYS = [
  'summary_prompt',
  'style',
  'building_type',
  'materials',
  'lighting',
  'camera_angle',
  'color_palette',
  'spatial_elements',
  'complexity',
] as const;

export type AnalysisConfidenceKey = (typeof ANALYSIS_CONFIDENCE_KEYS)[number];

export interface AnalysisCategories {
  style: string[];
  building_type: string;
  materials: string[];
  lighting: string;
  camera_angle: string;
  color_palette: string[];
  spatial_elements?: string[];
  complexity: number;
}

export type AnalysisConfidence = Partial<Record<AnalysisConfidenceKey, number>>;

export interface AnalysisResult {
  schema_version: string;
  summary_prompt: string;
  categories: AnalysisCategories;
  confidence: AnalysisConfidence;
}

export interface ParseAnalysisSuccess {
  ok: true;
  value: AnalysisResult;
}

export interface ParseAnalysisFailure {
  ok: false;
  error: string;
}

export type ParseAnalysisResult = ParseAnalysisSuccess | ParseAnalysisFailure;

const MAX_STRING_LENGTH = 500;
const MAX_ARRAY_ITEMS = 10;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseNonEmptyString(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }

  const normalized = value.trim();
  if (!normalized) {
    return null;
  }

  return normalized.slice(0, MAX_STRING_LENGTH);
}

function parseStringArray(value: unknown): string[] | null {
  if (!Array.isArray(value)) {
    return null;
  }

  const normalized = value
    .filter((entry) => typeof entry === 'string')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0)
    .slice(0, MAX_ARRAY_ITEMS)
    .map((entry) => entry.slice(0, MAX_STRING_LENGTH));

  if (normalized.length === 0) {
    return null;
  }

  return normalized;
}

function parseComplexity(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }

  if (value < 0 || value > 1) {
    return null;
  }

  return value;
}

function parseConfidence(value: unknown): AnalysisConfidence | null {
  if (!isRecord(value)) {
    return null;
  }

  const confidence: AnalysisConfidence = {};

  for (const key of ANALYSIS_CONFIDENCE_KEYS) {
    const candidate = value[key];

    if (candidate === undefined) {
      continue;
    }

    if (typeof candidate !== 'number' || !Number.isFinite(candidate)) {
      return null;
    }

    if (candidate < 0 || candidate > 1) {
      return null;
    }

    confidence[key] = candidate;
  }

  return confidence;
}

function parseCategories(value: unknown): AnalysisCategories | null {
  if (!isRecord(value)) {
    return null;
  }

  const style = parseStringArray(value.style);
  const buildingType = parseNonEmptyString(value.building_type);
  const materials = parseStringArray(value.materials);
  const lighting = parseNonEmptyString(value.lighting);
  const cameraAngle = parseNonEmptyString(value.camera_angle);
  const colorPalette = parseStringArray(value.color_palette);
  const spatialElements = parseStringArray(value.spatial_elements);
  const complexity = parseComplexity(value.complexity);

  if (
    !style ||
    !buildingType ||
    !materials ||
    !lighting ||
    !cameraAngle ||
    !colorPalette ||
    complexity === null
  ) {
    return null;
  }

  const result: AnalysisCategories = {
    style,
    building_type: buildingType,
    materials,
    lighting,
    camera_angle: cameraAngle,
    color_palette: colorPalette,
    complexity,
  };

  if (spatialElements) {
    result.spatial_elements = spatialElements;
  }

  return result;
}

export function parseAnalysisResult(input: unknown): ParseAnalysisResult {
  if (!isRecord(input)) {
    return { ok: false, error: 'Analysis payload must be an object.' };
  }

  const summaryPrompt = parseNonEmptyString(input.summary_prompt);
  if (!summaryPrompt) {
    return { ok: false, error: 'summary_prompt must be a non-empty string.' };
  }

  const categories = parseCategories(input.categories);
  if (!categories) {
    return { ok: false, error: 'categories must match the required schema.' };
  }

  const confidence = parseConfidence(input.confidence);
  if (!confidence) {
    return { ok: false, error: 'confidence must be an object with 0..1 numeric values.' };
  }

  return {
    ok: true,
    value: {
      schema_version:
        parseNonEmptyString(input.schema_version) ?? ANALYSIS_SCHEMA_VERSION,
      summary_prompt: summaryPrompt,
      categories,
      confidence,
    },
  };
}

export function isAnalysisResult(input: unknown): input is AnalysisResult {
  return parseAnalysisResult(input).ok;
}

