import { NextResponse } from 'next/server';
import {
  ANALYSIS_SCHEMA_VERSION,
  type AnalysisResult,
  parseAnalysisResult,
} from '@/lib/analysis';
import {
  createAnalysisCacheKey,
  getCachedAnalysis,
  setCachedAnalysis,
} from '@/lib/analysis-cache';
import {
  createAnalysis,
  getProjectByIdForSession,
  isDatabaseConfigured,
  recordUsageEvent,
} from '@/lib/db';
import {
  extractRequestIdentity,
  enforceRateLimit,
  parseImageDataUrl,
  parsePositiveIntegerEnv,
  validateImagePayloadSize,
} from '@/lib/request-guards';
import { getSessionIdFromRequest, normalizeIdentifier } from '@/lib/session';
import { consumeDailyUsage, type UsageDecision } from '@/lib/usage-meter';

// Use gemini-2.5-flash for vision analysis (2.0-flash lacks image analysis capability)
const VISION_MODEL = 'gemini-2.5-flash';
const MAX_OUTPUT_TOKENS = 1200;

const ANALYZE_RATE_LIMIT_PER_MINUTE = parsePositiveIntegerEnv(
  'ANALYZE_RATE_LIMIT_PER_MINUTE',
  10,
 1,
 120
);
const ANALYZE_MAX_IMAGE_BYTES = parsePositiveIntegerEnv(
  'ANALYZE_MAX_IMAGE_BYTES',
  5 * 1024 * 1024,
  256 * 1024,
  20 * 1024 * 1024
);
const ANALYZE_CACHE_TTL_SECONDS = parsePositiveIntegerEnv(
  'ANALYZE_CACHE_TTL_SECONDS',
  60 * 60 * 12,
 60,
  60 * 60 * 24 * 7
);
const ANALYZE_DAILY_CAP_GLOBAL = parsePositiveIntegerEnv(
  'ANALYZE_DAILY_CAP_GLOBAL',
  1000,
  0,
  500000
);
const ANALYZE_DAILY_CAP_PER_IDENTITY = parsePositiveIntegerEnv(
  'ANALYZE_DAILY_CAP_PER_IDENTITY',
  150,
  0,
  50000
);

function usageCapError(usage: UsageDecision) {
  const retryAfterSeconds = Math.max(Math.ceil((usage.resetAt - Date.now()) / 1000), 1);
  return NextResponse.json(
    {
      error:
        usage.reason === 'global_daily_cap'
          ? 'Daily analyze budget reached. Please retry after reset.'
          : 'Daily analyze limit reached for this session. Please retry after reset.',
      reason: usage.reason,
      retryAfterSeconds,
      dayKey: usage.dayKey,
      resetAt: new Date(usage.resetAt).toISOString(),
      globalUsed: usage.globalUsed,
      identityUsed: usage.identityUsed,
    },
    {
      status: 429,
      headers: {
        'Retry-After': String(retryAfterSeconds),
      },
    }
  );
}

function parseTokenMetrics(payload: unknown): { tokensIn: number | null; tokensOut: number | null } {
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
    return { tokensIn: null, tokensOut: null };
  }

  const usageMetadata = (payload as Record<string, unknown>).usageMetadata;
  if (
    typeof usageMetadata !== 'object' ||
    usageMetadata === null ||
    Array.isArray(usageMetadata)
  ) {
    return { tokensIn: null, tokensOut: null };
  }

  const promptTokenCount = (usageMetadata as Record<string, unknown>).promptTokenCount;
  const candidatesTokenCount = (usageMetadata as Record<string, unknown>).candidatesTokenCount;

  const tokensIn = Number.parseInt(String(promptTokenCount ?? ''), 10);
  const tokensOut = Number.parseInt(String(candidatesTokenCount ?? ''), 10);

  return {
    tokensIn: Number.isFinite(tokensIn) ? tokensIn : null,
    tokensOut: Number.isFinite(tokensOut) ? tokensOut : null,
  };
}

function extractJsonPayload(rawText: string): unknown | null {
  const fencedMatch = rawText.match(/```json\s*([\s\S]*?)```/i);
  const candidate = fencedMatch?.[1] ?? rawText;

  try {
    return JSON.parse(candidate);
  } catch {
    // Fall back to broad object matching when JSON comes with extra text.
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return null;
    }

    try {
      return JSON.parse(jsonMatch[0]);
    } catch {
      return null;
    }
  }
}

function getAnalysisInstruction(): string {
  return `Analyze this architectural image and return only valid JSON.

Required response schema:
{
  "schema_version": "${ANALYSIS_SCHEMA_VERSION}",
  "summary_prompt": "single detailed generation prompt",
  "categories": {
    "style": ["style 1", "style 2"],
    "building_type": "building type",
    "materials": ["material 1", "material 2"],
    "lighting": "lighting condition",
    "camera_angle": "camera framing or angle",
    "color_palette": ["color 1", "color 2"],
    "spatial_elements": ["floor: polished concrete", "walls: white plaster", "ceiling: exposed beams", "windows: floor-to-ceiling glass"],
    "complexity": 0.0
  },
  "confidence": {
    "summary_prompt": 0.0,
    "style": 0.0,
    "building_type": 0.0,
    "materials": 0.0,
    "lighting": 0.0,
    "camera_angle": 0.0,
    "color_palette": 0.0,
    "spatial_elements": 0.0,
    "complexity": 0.0
  }
}

Rules:
- Return only JSON with no markdown or extra keys.
- Use 0..1 for complexity and confidence fields.
- Keep arrays concise and relevant to architecture.
- spatial_elements: describe the key surfaces and architectural components visible (floor, walls, ceiling, windows, doors, columns, stairs, furniture, fixtures). Format each as "element: description".`;
}

function toApiResponse(analysis: AnalysisResult) {
  return {
    ...analysis,
    // Keep legacy compatibility for existing client state wiring.
    prompt: analysis.summary_prompt,
  };
}

async function maybePersistAnalysis(params: {
  request: Request;
  body: unknown;
  projectId: string | null;
  analysis: AnalysisResult;
}): Promise<
  | { ok: true; analysisId: string | null }
  | { ok: false; response: NextResponse<{ error: string }> }
> {
  const { request, body, projectId, analysis } = params;

  if (!projectId) {
    return { ok: true, analysisId: null };
  }

  if (!isDatabaseConfigured()) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Database not configured. Add POSTGRES_URL to persist analysis.' },
        { status: 500 }
      ),
    };
  }

  const sessionId = getSessionIdFromRequest(request, body);
  if (!sessionId) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error:
            'sessionId is required when projectId is provided (body.sessionId, query ?sessionId=, or x-session-id header).',
        },
        { status: 400 }
      ),
    };
  }

  const project = await getProjectByIdForSession(projectId, sessionId);
  if (!project) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Project not found.' }, { status: 404 }),
    };
  }

  const saved = await createAnalysis({
    projectId,
    analysis,
    sourceImageUrl: null,
  });

  return { ok: true, analysisId: saved.id };
}

export async function POST(request: Request) {
  let identityForLog = extractRequestIdentity(request);
  let sessionIdForLog: string | null = null;
  let projectIdForLog: string | null = null;

  try {
    const body: unknown = await request.json();
    const bodyRecord =
      typeof body === 'object' && body !== null && !Array.isArray(body)
        ? (body as Record<string, unknown>)
        : null;
    const image = bodyRecord?.image;
    const projectId = normalizeIdentifier(bodyRecord?.projectId);
    const identity = extractRequestIdentity(request, body);
    const sessionId = getSessionIdFromRequest(request, body);

    identityForLog = identity;
    sessionIdForLog = sessionId;
    projectIdForLog = projectId;

    const rate = await enforceRateLimit(
      request,
      'analyze',
      { windowMs: 60_000, max: ANALYZE_RATE_LIMIT_PER_MINUTE },
      body,
      identity
    );
    if (!rate.ok) {
      await recordUsageEvent({
        scope: 'analyze',
        eventType: 'rate_limited',
        identity,
        sessionId,
        projectId,
        statusCode: 429,
        reason: 'minute_rate_limit',
        metadata: {
          retryAfterSeconds: rate.result.retryAfterSeconds,
        },
      });

      return NextResponse.json(
        {
          error: 'Rate limit exceeded for analyze endpoint. Please retry later.',
          retryAfterSeconds: rate.result.retryAfterSeconds,
        },
        {
          status: 429,
          headers: {
            'Retry-After': String(rate.result.retryAfterSeconds),
          },
        }
      );
    }

    const parsedImage = parseImageDataUrl(image);
    if (!parsedImage) {
      await recordUsageEvent({
        scope: 'analyze',
        eventType: 'validation_error',
        identity,
        sessionId,
        projectId,
        statusCode: 400,
        reason: 'invalid_image_payload',
      });

      return NextResponse.json(
        { error: 'Image must be a supported base64 data URL (png, jpeg, webp, gif).' },
        { status: 400 }
      );
    }

    if (!validateImagePayloadSize(parsedImage.base64Data, ANALYZE_MAX_IMAGE_BYTES)) {
      await recordUsageEvent({
        scope: 'analyze',
        eventType: 'validation_error',
        identity,
        sessionId,
        projectId,
        statusCode: 413,
        reason: 'image_too_large',
        metadata: {
          maxBytes: ANALYZE_MAX_IMAGE_BYTES,
        },
      });

      return NextResponse.json(
        {
          error: `Image too large for analysis. Max allowed bytes: ${ANALYZE_MAX_IMAGE_BYTES}.`,
        },
        { status: 413 }
      );
    }

    const apiKey = process.env.GOOGLE_API_KEY;
    if (!apiKey) {
      await recordUsageEvent({
        scope: 'analyze',
        eventType: 'config_error',
        identity,
        sessionId,
        projectId,
        statusCode: 500,
        reason: 'missing_google_api_key',
      });

      return NextResponse.json(
        { error: 'Google API key not configured. Add GOOGLE_API_KEY to .env' },
        { status: 500 }
      );
    }

    const cacheKey = createAnalysisCacheKey({
      model: VISION_MODEL,
      schemaVersion: ANALYSIS_SCHEMA_VERSION,
      imageBase64Data: parsedImage.base64Data,
    });
    const cached = await getCachedAnalysis(cacheKey);
    if (cached) {
      const persisted = await maybePersistAnalysis({
        request,
        body,
        projectId,
        analysis: cached,
      });
      if (!persisted.ok) {
        await recordUsageEvent({
          scope: 'analyze',
          eventType: 'persist_error',
          identity,
          sessionId,
          projectId,
          statusCode: persisted.response.status,
          reason: 'analysis_persist_failed',
        });

        return persisted.response;
      }

      await recordUsageEvent({
        scope: 'analyze',
        eventType: 'cache_hit',
        identity,
        sessionId,
        projectId,
        analysisId: persisted.analysisId,
        statusCode: 200,
        metadata: {
          model: VISION_MODEL,
          cached: true,
        },
      });

      return NextResponse.json({
        ...toApiResponse(cached),
        projectId: projectId ?? null,
        analysisId: persisted.analysisId,
        cached: true,
      });
    }

    const usage = await consumeDailyUsage({
      scope: 'analyze',
      identity,
      globalDailyMax: ANALYZE_DAILY_CAP_GLOBAL,
      identityDailyMax: ANALYZE_DAILY_CAP_PER_IDENTITY,
    });
    if (!usage.allowed) {
      await recordUsageEvent({
        dayKey: usage.dayKey,
        scope: 'analyze',
        eventType: usage.reason,
        identity,
        sessionId,
        projectId,
        statusCode: 429,
        reason: usage.reason,
        metadata: {
          globalUsed: usage.globalUsed,
          identityUsed: usage.identityUsed,
          resetAt: usage.resetAt,
        },
      });

      return usageCapError(usage);
    }

    // Use Gemini Vision to analyze the image.
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${VISION_MODEL}:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                {
                  inlineData: {
                    mimeType: parsedImage.mimeType,
                    data: parsedImage.base64Data,
                  },
                },
                {
                  text: getAnalysisInstruction(),
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: MAX_OUTPUT_TOKENS,
            responseMimeType: 'application/json',
          },
        }),
      }
    );

    const data = await response.json();
    const tokenMetrics = parseTokenMetrics(data);
    if (!response.ok) {
      console.error('Google Vision error:', JSON.stringify(data));
      await recordUsageEvent({
        dayKey: usage.dayKey,
        scope: 'analyze',
        eventType: 'provider_error',
        identity,
        sessionId,
        projectId,
        statusCode: 500,
        reason: 'google_vision_error',
        tokensIn: tokenMetrics.tokensIn,
        tokensOut: tokenMetrics.tokensOut,
        metadata: {
          upstreamStatus: response.status,
        },
      });

      return NextResponse.json(
        { error: data.error?.message || 'Analysis failed' },
        { status: 500 }
      );
    }

    const candidates = data.candidates;
    if (!candidates || !candidates[0]?.content?.parts) {
      await recordUsageEvent({
        dayKey: usage.dayKey,
        scope: 'analyze',
        eventType: 'provider_error',
        identity,
        sessionId,
        projectId,
        statusCode: 500,
        reason: 'empty_model_response',
        tokensIn: tokenMetrics.tokensIn,
        tokensOut: tokenMetrics.tokensOut,
      });

      return NextResponse.json({ error: 'No response from vision model' }, { status: 500 });
    }

    const content = candidates[0].content.parts
      .map((part: { text?: string }) => part.text || '')
      .join('')
      .trim();

    const jsonPayload = extractJsonPayload(content);
    if (!jsonPayload) {
      await recordUsageEvent({
        dayKey: usage.dayKey,
        scope: 'analyze',
        eventType: 'provider_error',
        identity,
        sessionId,
        projectId,
        statusCode: 500,
        reason: 'invalid_json_from_model',
        tokensIn: tokenMetrics.tokensIn,
        tokensOut: tokenMetrics.tokensOut,
      });

      return NextResponse.json(
        { error: 'Analysis model did not return valid JSON, but you can still prompt!' },
        { status: 500 }
      );
    }

    const parsed = parseAnalysisResult(jsonPayload);
    if (!parsed.ok) {
      await recordUsageEvent({
        dayKey: usage.dayKey,
        scope: 'analyze',
        eventType: 'provider_error',
        identity,
        sessionId,
        projectId,
        statusCode: 500,
        reason: 'invalid_analysis_schema',
        tokensIn: tokenMetrics.tokensIn,
        tokensOut: tokenMetrics.tokensOut,
        metadata: {
          parserError: parsed.error,
        },
      });

      return NextResponse.json(
        { error: `Invalid analysis schema: ${parsed.error}` },
        { status: 500 }
      );
    }

    await setCachedAnalysis(cacheKey, parsed.value, ANALYZE_CACHE_TTL_SECONDS * 1000);

    const persisted = await maybePersistAnalysis({
      request,
      body,
      projectId,
      analysis: parsed.value,
    });
    if (!persisted.ok) {
      await recordUsageEvent({
        dayKey: usage.dayKey,
        scope: 'analyze',
        eventType: 'persist_error',
        identity,
        sessionId,
        projectId,
        statusCode: persisted.response.status,
        reason: 'analysis_persist_failed',
        tokensIn: tokenMetrics.tokensIn,
        tokensOut: tokenMetrics.tokensOut,
      });

      return persisted.response;
    }

    await recordUsageEvent({
      dayKey: usage.dayKey,
      scope: 'analyze',
      eventType: 'success',
      identity,
      sessionId,
      projectId,
      analysisId: persisted.analysisId,
      statusCode: 200,
      tokensIn: tokenMetrics.tokensIn,
      tokensOut: tokenMetrics.tokensOut,
      metadata: {
        cached: false,
        model: VISION_MODEL,
      },
    });

    return NextResponse.json({
      ...toApiResponse(parsed.value),
      projectId: projectId ?? null,
      analysisId: persisted.analysisId,
      cached: false,
    });
  } catch (err) {
    console.error('Analyze error:', err);
    await recordUsageEvent({
      scope: 'analyze',
      eventType: 'server_error',
      identity: identityForLog,
      sessionId: sessionIdForLog,
      projectId: projectIdForLog,
      statusCode: 500,
      reason: 'server_exception',
      metadata: {
        message: err instanceof Error ? err.message : 'Unknown analyze error',
      },
    });

    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
