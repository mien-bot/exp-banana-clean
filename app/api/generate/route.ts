import { NextResponse } from 'next/server';
import { parseAnalysisResult } from '@/lib/analysis';
import {
  createGeneration,
  getProjectByIdForSession,
  isDatabaseConfigured,
  recordUsageEvent,
} from '@/lib/db';
import { buildArchitecturePrompt } from '@/lib/prompt-builder';
import {
  extractRequestIdentity,
  enforceRateLimit,
  parseImageDataUrl,
  parsePositiveIntegerEnv,
  validateImagePayloadSize,
} from '@/lib/request-guards';
import { getSessionIdFromRequest, normalizeIdentifier } from '@/lib/session';
import {
  getStorageProviderName,
  isStorageConfigured,
  uploadGeneratedDataUrl,
} from '@/lib/storage';
import { consumeDailyUsage, type UsageDecision } from '@/lib/usage-meter';

// Use gemini-2.0-flash-preview-05-20 for image generation (native image output)
const IMAGE_MODEL = 'gemini-2.0-flash-preview-05-20';

const GENERATE_RATE_LIMIT_PER_MINUTE = parsePositiveIntegerEnv(
  'GENERATE_RATE_LIMIT_PER_MINUTE',
  6,
  1,
  60
);
const GENERATE_MAX_IMAGE_BYTES = parsePositiveIntegerEnv(
  'GENERATE_MAX_IMAGE_BYTES',
  8 * 1024 * 1024,
  256 * 1024,
  20 * 1024 * 1024
);
const GENERATE_MAX_PROMPT_CHARS = parsePositiveIntegerEnv(
  'GENERATE_MAX_PROMPT_CHARS',
  4000,
  256,
  12000
);
const GENERATE_DAILY_CAP_GLOBAL = parsePositiveIntegerEnv(
  'GENERATE_DAILY_CAP_GLOBAL',
  400,
  0,
  500000
);
const GENERATE_DAILY_CAP_PER_IDENTITY = parsePositiveIntegerEnv(
  'GENERATE_DAILY_CAP_PER_IDENTITY',
  80,
  0,
  50000
);

function normalizePrompt(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function clampPrompt(value: string, maxChars: number): string {
  if (value.length <= maxChars) {
    return value;
  }

  return value.slice(0, maxChars);
}

function usageCapError(usage: UsageDecision) {
  const retryAfterSeconds = Math.max(Math.ceil((usage.resetAt - Date.now()) / 1000), 1);
  return NextResponse.json(
    {
      error:
        usage.reason === 'global_daily_cap'
          ? 'Daily generate budget reached. Please retry after reset.'
          : 'Daily generate limit reached for this session. Please retry after reset.',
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

export async function POST(request: Request) {
  let identityForLog = extractRequestIdentity(request);
  let sessionIdForLog: string | null = null;
  let projectIdForLog: string | null = null;
  let analysisIdForLog: string | null = null;

  try {
    const body: unknown = await request.json();
    const bodyRecord =
      typeof body === 'object' && body !== null && !Array.isArray(body)
        ? (body as Record<string, unknown>)
        : null;
    const image = bodyRecord?.image;
    const projectId = normalizeIdentifier(bodyRecord?.projectId);
    const analysisId = normalizeIdentifier(bodyRecord?.analysisId);
    const identity = extractRequestIdentity(request, body);
    const sessionId = getSessionIdFromRequest(request, body);

    identityForLog = identity;
    sessionIdForLog = sessionId;
    projectIdForLog = projectId;
    analysisIdForLog = analysisId;

    const rate = await enforceRateLimit(
      request,
      'generate',
      { windowMs: 60_000, max: GENERATE_RATE_LIMIT_PER_MINUTE },
      body,
      identity
    );
    if (!rate.ok) {
      await recordUsageEvent({
        scope: 'generate',
        eventType: 'rate_limited',
        identity,
        sessionId,
        projectId,
        analysisId,
        statusCode: 429,
        reason: 'minute_rate_limit',
        metadata: {
          retryAfterSeconds: rate.result.retryAfterSeconds,
        },
      });

      return NextResponse.json(
        {
          error: 'Rate limit exceeded for generate endpoint. Please retry later.',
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

    let parsedImage: ReturnType<typeof parseImageDataUrl> = null;
    if (image !== undefined && image !== null) {
      parsedImage = parseImageDataUrl(image);
      if (!parsedImage) {
        await recordUsageEvent({
          scope: 'generate',
          eventType: 'validation_error',
          identity,
          sessionId,
          projectId,
          analysisId,
          statusCode: 400,
          reason: 'invalid_reference_image',
        });

        return NextResponse.json(
          { error: 'Reference image must be a supported base64 data URL (png, jpeg, webp, gif).' },
          { status: 400 }
        );
      }

      if (!validateImagePayloadSize(parsedImage.base64Data, GENERATE_MAX_IMAGE_BYTES)) {
        await recordUsageEvent({
          scope: 'generate',
          eventType: 'validation_error',
          identity,
          sessionId,
          projectId,
          analysisId,
          statusCode: 413,
          reason: 'reference_image_too_large',
          metadata: {
            maxBytes: GENERATE_MAX_IMAGE_BYTES,
          },
        });

        return NextResponse.json(
          {
            error: `Reference image too large for generation. Max allowed bytes: ${GENERATE_MAX_IMAGE_BYTES}.`,
          },
          { status: 413 }
        );
      }
    }

    const rawPrompt = clampPrompt(normalizePrompt(bodyRecord?.prompt), GENERATE_MAX_PROMPT_CHARS);
    let finalPrompt = rawPrompt;
    const hasAnalysisPayload = bodyRecord?.analysis !== undefined;

    if (hasAnalysisPayload) {
      const parsed = parseAnalysisResult(bodyRecord?.analysis);

      if (!parsed.ok) {
        await recordUsageEvent({
          scope: 'generate',
          eventType: 'validation_error',
          identity,
          sessionId,
          projectId,
          analysisId,
          statusCode: 400,
          reason: 'invalid_analysis_payload',
          metadata: {
            parserError: parsed.error,
          },
        });

        return NextResponse.json(
          { error: `Invalid analysis payload: ${parsed.error}` },
          { status: 400 }
        );
      }

      finalPrompt = buildArchitecturePrompt({
        userPrompt: rawPrompt,
        summaryPrompt: parsed.value.summary_prompt,
        categories: parsed.value.categories,
      });
    } else {
      finalPrompt = buildArchitecturePrompt({ userPrompt: rawPrompt });
    }

    if (!rawPrompt && !hasAnalysisPayload) {
      await recordUsageEvent({
        scope: 'generate',
        eventType: 'validation_error',
        identity,
        sessionId,
        projectId,
        analysisId,
        statusCode: 400,
        reason: 'missing_prompt',
      });

      return NextResponse.json({ error: 'Prompt required' }, { status: 400 });
    }

    const usage = await consumeDailyUsage({
      scope: 'generate',
      identity,
      globalDailyMax: GENERATE_DAILY_CAP_GLOBAL,
      identityDailyMax: GENERATE_DAILY_CAP_PER_IDENTITY,
    });
    if (!usage.allowed) {
      await recordUsageEvent({
        dayKey: usage.dayKey,
        scope: 'generate',
        eventType: usage.reason,
        identity,
        sessionId,
        projectId,
        analysisId,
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

    const apiKey = process.env.GOOGLE_API_KEY;
    if (!apiKey) {
      await recordUsageEvent({
        dayKey: usage.dayKey,
        scope: 'generate',
        eventType: 'config_error',
        identity,
        sessionId,
        projectId,
        analysisId,
        statusCode: 500,
        reason: 'missing_google_api_key',
      });

      return NextResponse.json(
        { error: 'Google API key not configured. Add GOOGLE_API_KEY to .env' },
        { status: 500 }
      );
    }

    // Build the request for Gemini with image generation.
    const contents: Array<{
      role: string;
      parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }>;
    }> = [{ role: 'user', parts: [] }];

    if (parsedImage) {
      // Image-to-image: include the reference image.
      contents[0].parts = [
        {
          inlineData: {
            mimeType: parsedImage.mimeType,
            data: parsedImage.base64Data,
          },
        },
        {
          text: `Generate an architectural image based on this reference. Create: ${finalPrompt}`,
        },
      ];
    } else {
      // Text-to-image.
      contents[0].parts = [
        {
          text: `Generate a high-quality architectural image. ${finalPrompt}`,
        },
      ];
    }

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${IMAGE_MODEL}:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          contents,
          generationConfig: {
            responseModalities: ['image', 'text'],
          },
        }),
      }
    );

    const data = await response.json();
    const tokenMetrics = parseTokenMetrics(data);

    if (!response.ok) {
      console.error('Google API error:', JSON.stringify(data));
      await recordUsageEvent({
        dayKey: usage.dayKey,
        scope: 'generate',
        eventType: 'provider_error',
        identity,
        sessionId,
        projectId,
        analysisId,
        statusCode: 500,
        reason: 'google_generate_error',
        tokensIn: tokenMetrics.tokensIn,
        tokensOut: tokenMetrics.tokensOut,
        metadata: {
          upstreamStatus: response.status,
        },
      });

      return NextResponse.json(
        { error: data.error?.message || 'Generation failed' },
        { status: 500 }
      );
    }

    // Extract image from response.
    const candidates = data.candidates;
    if (!candidates || !candidates[0]?.content?.parts) {
      await recordUsageEvent({
        dayKey: usage.dayKey,
        scope: 'generate',
        eventType: 'provider_error',
        identity,
        sessionId,
        projectId,
        analysisId,
        statusCode: 500,
        reason: 'empty_model_response',
        tokensIn: tokenMetrics.tokensIn,
        tokensOut: tokenMetrics.tokensOut,
      });

      return NextResponse.json({ error: 'No image generated' }, { status: 500 });
    }

    let imageUrl: string | null = null;

    for (const part of candidates[0].content.parts) {
      if (part.inlineData) {
        const mimeType = part.inlineData.mimeType || 'image/png';
        imageUrl = `data:${mimeType};base64,${part.inlineData.data}`;
        break;
      }
    }

    if (!imageUrl) {
      const textResponse = candidates[0]?.content?.parts?.[0]?.text;
      await recordUsageEvent({
        dayKey: usage.dayKey,
        scope: 'generate',
        eventType: 'provider_error',
        identity,
        sessionId,
        projectId,
        analysisId,
        statusCode: 500,
        reason: 'no_image_in_response',
        tokensIn: tokenMetrics.tokensIn,
        tokensOut: tokenMetrics.tokensOut,
      });

      return NextResponse.json(
        {
          error: 'No image in response',
          debug: textResponse,
        },
        { status: 500 }
      );
    }

    let persistedGenerationId: string | null = null;
    let finalImageUrl = imageUrl;

    if (projectId) {
      if (!isDatabaseConfigured()) {
        await recordUsageEvent({
          dayKey: usage.dayKey,
          scope: 'generate',
          eventType: 'persist_error',
          identity,
          sessionId,
          projectId,
          analysisId,
          statusCode: 500,
          reason: 'database_not_configured',
          tokensIn: tokenMetrics.tokensIn,
          tokensOut: tokenMetrics.tokensOut,
        });

        return NextResponse.json(
          { error: 'Database not configured. Add POSTGRES_URL to persist generation.' },
          { status: 500 }
        );
      }

      if (!isStorageConfigured()) {
        await recordUsageEvent({
          dayKey: usage.dayKey,
          scope: 'generate',
          eventType: 'persist_error',
          identity,
          sessionId,
          projectId,
          analysisId,
          statusCode: 500,
          reason: 'storage_not_configured',
          tokensIn: tokenMetrics.tokensIn,
          tokensOut: tokenMetrics.tokensOut,
        });

        return NextResponse.json(
          {
            error:
              'Storage not configured. Add Cloudflare R2 env vars or BLOB_READ_WRITE_TOKEN to persist generation.',
          },
          { status: 500 }
        );
      }

      if (!sessionId) {
        await recordUsageEvent({
          dayKey: usage.dayKey,
          scope: 'generate',
          eventType: 'validation_error',
          identity,
          sessionId,
          projectId,
          analysisId,
          statusCode: 400,
          reason: 'missing_session_id_for_project',
          tokensIn: tokenMetrics.tokensIn,
          tokensOut: tokenMetrics.tokensOut,
        });

        return NextResponse.json(
          {
            error:
              'sessionId is required when projectId is provided (body.sessionId, query ?sessionId=, or x-session-id header).',
          },
          { status: 400 }
        );
      }

      const project = await getProjectByIdForSession(projectId, sessionId);
      if (!project) {
        await recordUsageEvent({
          dayKey: usage.dayKey,
          scope: 'generate',
          eventType: 'persist_error',
          identity,
          sessionId,
          projectId,
          analysisId,
          statusCode: 404,
          reason: 'project_not_found',
          tokensIn: tokenMetrics.tokensIn,
          tokensOut: tokenMetrics.tokensOut,
        });

        return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
      }

      const generationId = crypto.randomUUID();
      const upload = await uploadGeneratedDataUrl({
        projectId,
        generationId,
        dataUrl: imageUrl,
      });

      const saved = await createGeneration({
        id: generationId,
        projectId,
        analysisId,
        promptUsed: finalPrompt,
        blobUrl: upload.url,
      });

      persistedGenerationId = saved.id;
      finalImageUrl = saved.blobUrl;
    }

    await recordUsageEvent({
      dayKey: usage.dayKey,
      scope: 'generate',
      eventType: 'success',
      identity,
      sessionId,
      projectId,
      analysisId,
      generationId: persistedGenerationId,
      statusCode: 200,
      tokensIn: tokenMetrics.tokensIn,
      tokensOut: tokenMetrics.tokensOut,
      metadata: {
        model: IMAGE_MODEL,
        persisted: Boolean(persistedGenerationId),
      },
    });

    return NextResponse.json({
      imageUrl: finalImageUrl,
      promptUsed: finalPrompt,
      projectId: projectId ?? null,
      analysisId: analysisId ?? null,
      generationId: persistedGenerationId,
      persisted: Boolean(persistedGenerationId),
      storageProvider: getStorageProviderName(),
    });
  } catch (err) {
    console.error('Generate error:', err);
    await recordUsageEvent({
      scope: 'generate',
      eventType: 'server_error',
      identity: identityForLog,
      sessionId: sessionIdForLog,
      projectId: projectIdForLog,
      analysisId: analysisIdForLog,
      statusCode: 500,
      reason: 'server_exception',
      metadata: {
        message: err instanceof Error ? err.message : 'Unknown generate error',
      },
    });

    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
