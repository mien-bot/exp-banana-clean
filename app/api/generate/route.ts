import { NextResponse } from 'next/server';
import { parseAnalysisResult } from '@/lib/analysis';
import {
  createGeneration,
  getProjectByIdForSession,
  isDatabaseConfigured,
  recordUsageEvent,
} from '@/lib/db';
import { buildArchitecturePrompt, type PromptSettings, type ElementOverrides } from '@/lib/prompt-builder';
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

// Use gemini-2.5-flash-image for image generation (native image output)
const IMAGE_MODEL = 'gemini-2.5-flash-image';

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

// --- IP-based lifetime generation cap ---
const IP_GENERATION_CAP = 5;
const ACCESS_CODE = process.env.GENERATE_ACCESS_CODE ?? 'liu';

interface IpCapStore {
  counts: Map<string, number>;
}

declare global {
  // eslint-disable-next-line no-var
  var __nanobananaIpCapStore: IpCapStore | undefined;
}

function getIpCapStore(): IpCapStore {
  if (!globalThis.__nanobananaIpCapStore) {
    globalThis.__nanobananaIpCapStore = { counts: new Map() };
  }
  return globalThis.__nanobananaIpCapStore;
}

function getIpFromRequest(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  return request.headers.get('x-real-ip')?.trim() || 'unknown';
}

function checkIpCap(ip: string): { allowed: boolean; used: number } {
  const store = getIpCapStore();
  const used = store.counts.get(ip) ?? 0;
  return { allowed: used < IP_GENERATION_CAP, used };
}

function incrementIpCap(ip: string): void {
  const store = getIpCapStore();
  store.counts.set(ip, (store.counts.get(ip) ?? 0) + 1);
}

const ALLOWED_OVERRIDE_KEYS = new Set<keyof ElementOverrides>([
  'building_type',
  'materials',
  'lighting',
  'color_palette',
  'spatial_elements',
]);

const MAX_OVERRIDE_CHARS = 400;

function parsePromptSettings(value: unknown): PromptSettings {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return {};
  }

  const raw = value as Record<string, unknown>;
  const settings: PromptSettings = {};

  // Clamp sliders to 0-100
  if (typeof raw.stylizationStrength === 'number' && Number.isFinite(raw.stylizationStrength)) {
    settings.stylizationStrength = Math.max(0, Math.min(100, raw.stylizationStrength));
  }
  if (typeof raw.materialRealism === 'number' && Number.isFinite(raw.materialRealism)) {
    settings.materialRealism = Math.max(0, Math.min(100, raw.materialRealism));
  }
  if (typeof raw.promptAdherence === 'number' && Number.isFinite(raw.promptAdherence)) {
    settings.promptAdherence = Math.max(0, Math.min(100, raw.promptAdherence));
  }
  if (typeof raw.preserveGeometry === 'boolean') {
    settings.preserveGeometry = raw.preserveGeometry;
  }
  if (typeof raw.preserveView === 'boolean') {
    settings.preserveView = raw.preserveView;
  }
  if (typeof raw.stylePreset === 'string' && raw.stylePreset.trim()) {
    settings.stylePreset = raw.stylePreset.trim().slice(0, MAX_OVERRIDE_CHARS);
  }

  // Parse element overrides — only allow known keys, truncate values
  if (typeof raw.elementOverrides === 'object' && raw.elementOverrides !== null && !Array.isArray(raw.elementOverrides)) {
    const overrides: ElementOverrides = {};
    const rawOverrides = raw.elementOverrides as Record<string, unknown>;
    for (const key of Object.keys(rawOverrides)) {
      if (ALLOWED_OVERRIDE_KEYS.has(key as keyof ElementOverrides) && typeof rawOverrides[key] === 'string') {
        const trimmed = (rawOverrides[key] as string).trim().slice(0, MAX_OVERRIDE_CHARS);
        if (trimmed) {
          overrides[key as keyof ElementOverrides] = trimmed;
        }
      }
    }
    if (Object.keys(overrides).length > 0) {
      settings.elementOverrides = overrides;
    }
  }

  return settings;
}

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

    // Check access code — bypass IP cap if valid
    const accessCode = typeof bodyRecord?.accessCode === 'string' ? bodyRecord.accessCode.trim() : '';
    const hasValidCode = accessCode === ACCESS_CODE;

    // IP-based lifetime generation cap (skip if valid access code)
    if (!hasValidCode) {
      const ip = getIpFromRequest(request);
      const cap = checkIpCap(ip);
      if (!cap.allowed) {
        return NextResponse.json(
          {
            error: `Free generation limit reached (${IP_GENERATION_CAP}). Enter an access code to continue.`,
            reason: 'ip_generation_cap',
            used: cap.used,
            limit: IP_GENERATION_CAP,
          },
          { status: 429 }
        );
      }
    }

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
    const promptSettings = parsePromptSettings(bodyRecord?.settings);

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
        settings: promptSettings,
      });
    } else {
      finalPrompt = buildArchitecturePrompt({ userPrompt: rawPrompt, settings: promptSettings });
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

    const generationConfig: Record<string, unknown> = {
      responseModalities: ['image', 'text'],
    };

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${IMAGE_MODEL}:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          contents,
          generationConfig,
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

    // Upload generated image to R2 if storage is configured (no DB required)
    const generationId = crypto.randomUUID();
    if (isStorageConfigured()) {
      try {
        const upload = await uploadGeneratedDataUrl({
          projectId: projectId || 'anonymous',
          generationId,
          dataUrl: imageUrl,
        });
        finalImageUrl = upload.url;
      } catch (uploadErr) {
        // Non-blocking: fall back to base64 data URL if upload fails
        console.error('R2 upload failed, using data URL:', uploadErr);
      }
    }

    // Optionally persist to database if both projectId and Postgres are available
    if (projectId && isDatabaseConfigured() && sessionId) {
      try {
        const project = await getProjectByIdForSession(projectId, sessionId);
        if (project) {
          const saved = await createGeneration({
            id: generationId,
            projectId,
            analysisId,
            promptUsed: finalPrompt,
            blobUrl: finalImageUrl,
          });
          persistedGenerationId = saved.id;
        }
      } catch (dbErr) {
        // Non-blocking: skip DB persistence if it fails
        console.error('DB persist failed:', dbErr);
      }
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

    // Increment IP generation counter on success (only for non-code users)
    if (!hasValidCode) {
      incrementIpCap(getIpFromRequest(request));
    }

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
