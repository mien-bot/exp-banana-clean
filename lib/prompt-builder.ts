import type { AnalysisCategories } from '@/lib/analysis';

export type ElementOverrides = Partial<
  Record<'building_type' | 'materials' | 'lighting' | 'color_palette' | 'spatial_elements', string>
>;

export const STYLE_PRESET_MAP: Record<string, string> = {
  'Editorial Luxury':
    'high-end editorial photography, luxury interiors, warm golden tones, shallow depth of field, Architectural Digest aesthetic',
  'Soft Minimal':
    'soft diffused natural light, muted neutral palette, clean scandinavian minimalism, airy open spaces, gentle shadows',
  'Cinematic Mood':
    'cinematic color grading, dramatic shadows, moody atmospheric lighting, film grain, wide-angle lens distortion',
  'Scandinavian Natural':
    'pale birch and oak wood, linen textures, cool daylight, hygge coziness, organic rounded forms, white walls',
  'High-Contrast Modern':
    'stark black and white contrasts, bold geometric forms, hard directional lighting, brutalist edges, glass and steel',
  'Warm Hospitality':
    'warm ambient glow, rich earth tones, welcoming atmosphere, soft furnishings, intimate boutique hotel aesthetic',
  'Photoreal Material':
    'ultra-realistic material textures, accurate reflections and refractions, PBR-quality surface detail, studio lighting setup',
  'Pencil Sketch':
    'hand-drawn architectural pencil sketch on white paper, loose gestural graphite strokes, visible construction lines, crosshatching for shadows, freehand perspective, rough textured edges, design concept sketch style',
  'Watercolor':
    'loose architectural watercolor painting, wet-on-wet washes bleeding at edges, transparent color layers, visible paper grain texture, soft pigment gradients, splashes and drips, unpainted white highlights, plein air watercolor illustration',
  'Ink Line Work':
    'precise architectural ink drawing, fine-tip pen line work, clean sharp contours, stippling and hatching for tone, black ink on white paper, technical pen illustration style, varying line weight for depth, no color fill',
  'Oil Painting':
    'thick impasto oil painting of architecture, visible palette knife strokes and brush texture, rich saturated pigments, painterly light and shadow, canvas texture visible, impressionist to post-impressionist rendering, bold color mixing on surface',
  'Charcoal Drawing':
    'expressive charcoal architectural drawing on textured paper, deep velvety blacks and soft gray mid-tones, smudged edges and atmospheric blending, dramatic chiaroscuro contrast, erased highlights, raw and moody sketch quality',
  'Marker Render':
    'architectural marker rendering, bold Copic marker strokes with visible streaks, layered transparent marker washes, crisp ink outlines underneath, warm gray and earth tone markers, presentation board quality, design studio hand-rendering',
  'Blueprint Technical':
    'white line technical drawing on deep blue cyanotype background, precise architectural drafting, dimension lines and annotations, orthographic projection, engineering blueprint style, grid overlay, mechanical precision lettering',
  'Pastel Soft':
    'soft pastel architectural illustration, chalky blended color, gentle diffused light, dreamy atmospheric perspective, powdery matte texture, warm and cool pastel tones layered, delicate and ethereal mood, textured paper grain',
  'Gouache Illustration':
    'flat opaque gouache architectural illustration, bold matte color blocks, clean graphic shapes, mid-century modern illustration style, limited color palette, strong silhouettes, poster-like composition, hand-painted quality',
  'Collage Mixed Media':
    'mixed media architectural collage, torn paper textures, layered photographs and painted surfaces, found material textures, overlapping transparent layers, scrapbook assemblage, experimental composition, visible cut edges and tape',
};

export interface PromptSettings {
  elementOverrides?: ElementOverrides;
  stylizationStrength?: number;
  materialRealism?: number;
  promptAdherence?: number;
  preserveGeometry?: boolean;
  preserveView?: boolean;
  stylePreset?: string;
}

export interface PromptBuildInput {
  userPrompt?: string;
  summaryPrompt?: string;
  categories?: Partial<AnalysisCategories>;
  settings?: PromptSettings;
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

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function buildSliderModifiers(settings: PromptSettings): string[] {
  const mods: string[] = [];

  if (settings.stylizationStrength !== undefined) {
    const v = clamp(settings.stylizationStrength, 0, 100);
    if (v >= 80) {
      mods.push('heavily stylized, bold artistic interpretation, exaggerated forms and colors');
    } else if (v >= 60) {
      mods.push('moderately stylized, artistic flair with some creative liberties');
    } else if (v >= 40) {
      // neutral zone — no modifier
    } else if (v >= 20) {
      mods.push('restrained stylization, leaning toward photorealism');
    } else {
      mods.push('strictly photorealistic rendering, no artistic stylization');
    }
  }

  if (settings.materialRealism !== undefined) {
    const v = clamp(settings.materialRealism, 0, 100);
    if (v >= 80) {
      mods.push('hyper-realistic material textures with micro-detail, accurate specular highlights, visible grain and imperfections');
    } else if (v >= 60) {
      mods.push('realistic material textures with clear surface detail');
    } else if (v >= 40) {
      // neutral zone — no modifier
    } else if (v >= 20) {
      mods.push('simplified material representation, reduced texture detail');
    } else {
      mods.push('flat material shading, abstracted surfaces, minimal texture');
    }
  }

  if (settings.preserveGeometry !== undefined) {
    if (settings.preserveGeometry) {
      mods.push('strictly preserve the original architectural geometry, proportions, and spatial layout');
    } else {
      mods.push('freely reinterpret and transform the architectural form and proportions');
    }
  }

  if (settings.preserveView !== undefined) {
    if (settings.preserveView) {
      mods.push('IMPORTANT: maintain the exact same camera angle, viewpoint, perspective, and framing as the reference image');
    } else {
      mods.push('feel free to change the camera angle, viewpoint, and framing');
    }
  }

  return mods;
}

export function buildArchitecturePrompt(input: PromptBuildInput): string {
  const parts: string[] = [];
  const settings = input.settings ?? {};
  const overrides = settings.elementOverrides ?? {};
  const promptAdherence = settings.promptAdherence !== undefined
    ? clamp(settings.promptAdherence, 0, 100)
    : 50;

  // Style preset — use descriptive mapping
  if (settings.stylePreset) {
    const descriptor = STYLE_PRESET_MAP[settings.stylePreset];
    if (descriptor) {
      parts.push(descriptor);
    } else {
      parts.push(`style: ${settings.stylePreset}`);
    }
  }

  const userPrompt = normalizeText(input.userPrompt);
  const summaryPrompt = normalizeText(input.summaryPrompt);

  // High prompt adherence: user prompt emphasized first + emphasis wrapper
  if (promptAdherence >= 70 && userPrompt) {
    if (promptAdherence >= 85) {
      parts.push(`IMPORTANT — follow this instruction closely: ${userPrompt}`);
    } else {
      parts.push(userPrompt);
    }
  }

  // Category parts: use override if provided, else detected value
  const categories = input.categories;
  if (categories) {
    // Style always comes from detected analysis (preset handles user style choice)
    const style = normalizeList(categories.style);
    if (style.length > 0) {
      parts.push(`detected style: ${style.join(', ')}`);
    }

    const buildingTypeOverride = normalizeText(overrides.building_type);
    if (buildingTypeOverride) {
      parts.push(`building type: ${buildingTypeOverride}`);
    } else {
      const buildingType = normalizeText(categories.building_type);
      if (buildingType) {
        parts.push(`building type: ${buildingType}`);
      }
    }

    const materialsOverride = normalizeText(overrides.materials);
    if (materialsOverride) {
      parts.push(`materials: ${materialsOverride}`);
    } else {
      const materials = normalizeList(categories.materials);
      if (materials.length > 0) {
        parts.push(`materials: ${materials.join(', ')}`);
      }
    }

    const lightingOverride = normalizeText(overrides.lighting);
    if (lightingOverride) {
      parts.push(`lighting: ${lightingOverride}`);
    } else {
      const lighting = normalizeText(categories.lighting);
      if (lighting) {
        parts.push(`lighting: ${lighting}`);
      }
    }

    const cameraAngle = normalizeText(categories.camera_angle);
    if (cameraAngle) {
      parts.push(`camera angle: ${cameraAngle}`);
    }

    const colorPaletteOverride = normalizeText(overrides.color_palette);
    if (colorPaletteOverride) {
      parts.push(`color palette: ${colorPaletteOverride}`);
    } else {
      const colorPalette = normalizeList(categories.color_palette);
      if (colorPalette.length > 0) {
        parts.push(`color palette: ${colorPalette.join(', ')}`);
      }
    }

    const spatialOverride = normalizeText(overrides.spatial_elements);
    if (spatialOverride) {
      parts.push(`spatial elements: ${spatialOverride}`);
    } else {
      const spatialElements = normalizeList(categories.spatial_elements);
      if (spatialElements.length > 0) {
        parts.push(`spatial elements: ${spatialElements.join(', ')}`);
      }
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

  // Low/normal prompt adherence: user prompt after detected categories
  if (promptAdherence < 70 && userPrompt) {
    if (promptAdherence < 25) {
      parts.push(`optional suggestion (prioritize detected elements above): ${userPrompt}`);
    } else {
      parts.push(userPrompt);
    }
  } else if (!userPrompt && summaryPrompt) {
    parts.push(summaryPrompt);
  }

  // Slider modifiers
  const sliderMods = buildSliderModifiers(settings);
  for (const mod of sliderMods) {
    parts.push(mod);
  }

  parts.push(QUALITY_DIRECTIVES.join(', '));

  return parts
    .map((part) => part.trim())
    .filter((part, index, allParts) => part.length > 0 && allParts.indexOf(part) === index)
    .join('. ');
}
