import type { AnalysisCategories } from '@/lib/analysis';

export interface PromptBuildInput {
  userPrompt?: string;
  summaryPrompt?: string;
  categories?: Partial<AnalysisCategories>;
}

const QUALITY_DIRECTIVES = [
  'architectural photography',
  'minimal composition',
  'clean lines',
  'high detail',
  'professional lighting',
];

function normalizeText(value: unknown): string {
  if (typeof value !== 'string') {
    return '';
  }

  return value.trim();
}

function normalizeList(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter((item) => typeof item === 'string')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

function complexityToDescriptor(complexity: number): string {
  if (complexity < 0.25) {
    return 'simple massing, restrained detail';
  }

  if (complexity < 0.5) {
    return 'balanced composition, selective detail';
  }

  if (complexity < 0.75) {
    return 'layered forms, rich material contrast';
  }

  return 'highly articulated geometry, intricate detail';
}

export function buildArchitecturePrompt(input: PromptBuildInput): string {
  const parts: string[] = [];

  const userPrompt = normalizeText(input.userPrompt);
  const summaryPrompt = normalizeText(input.summaryPrompt);

  if (userPrompt) {
    parts.push(userPrompt);
  } else if (summaryPrompt) {
    parts.push(summaryPrompt);
  }

  const categories = input.categories;
  if (categories) {
    const style = normalizeList(categories.style);
    if (style.length > 0) {
      parts.push(`style: ${style.join(', ')}`);
    }

    const buildingType = normalizeText(categories.building_type);
    if (buildingType) {
      parts.push(`building type: ${buildingType}`);
    }

    const materials = normalizeList(categories.materials);
    if (materials.length > 0) {
      parts.push(`materials: ${materials.join(', ')}`);
    }

    const lighting = normalizeText(categories.lighting);
    if (lighting) {
      parts.push(`lighting: ${lighting}`);
    }

    const cameraAngle = normalizeText(categories.camera_angle);
    if (cameraAngle) {
      parts.push(`camera angle: ${cameraAngle}`);
    }

    const colorPalette = normalizeList(categories.color_palette);
    if (colorPalette.length > 0) {
      parts.push(`color palette: ${colorPalette.join(', ')}`);
    }

    if (
      typeof categories.complexity === 'number' &&
      Number.isFinite(categories.complexity) &&
      categories.complexity >= 0 &&
      categories.complexity <= 1
    ) {
      parts.push(`complexity: ${complexityToDescriptor(categories.complexity)}`);
    }
  }

  parts.push(QUALITY_DIRECTIVES.join(', '));

  return parts
    .map((part) => part.trim())
    .filter((part, index, allParts) => part.length > 0 && allParts.indexOf(part) === index)
    .join('. ');
}

