import { checkRateLimit, type RateLimitResult, type RateLimitRule } from '@/lib/rate-limit';

const DATA_URL_PATTERN = /^data:([^;]+);base64,(.+)$/;

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

export interface ParsedDataUrl {
  mimeType: string;
  base64Data: string;
}

export interface RateLimitDecision {
  ok: boolean;
  result: RateLimitResult;
}

function normalizeSessionId(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  return trimmed.slice(0, 128);
}

function parseForwardedFor(value: string | null): string | null {
  if (!value) {
    return null;
  }

  const first = value.split(',')[0]?.trim();
  return first && first.length > 0 ? first : null;
}

function normalizeIp(value: string | null): string | null {
  if (!value) {
    return null;
  }

  const normalized = value.trim();
  if (!normalized) {
    return null;
  }

  return normalized.slice(0, 128);
}

function estimateBase64SizeBytes(base64Data: string): number {
  const normalized = base64Data.replace(/\s/g, '');
  const padding = normalized.endsWith('==') ? 2 : normalized.endsWith('=') ? 1 : 0;
  return Math.floor((normalized.length * 3) / 4) - padding;
}

export function parseImageDataUrl(value: unknown): ParsedDataUrl | null {
  if (typeof value !== 'string') {
    return null;
  }

  const match = value.match(DATA_URL_PATTERN);
  if (!match) {
    return null;
  }

  const mimeType = match[1]?.trim().toLowerCase();
  const base64Data = match[2]?.trim();

  if (!mimeType || !base64Data) {
    return null;
  }

  if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
    return null;
  }

  return { mimeType, base64Data };
}

export function validateImagePayloadSize(base64Data: string, maxBytes: number): boolean {
  if (maxBytes <= 0) {
    return false;
  }

  return estimateBase64SizeBytes(base64Data) <= maxBytes;
}

export function extractRequestIdentity(request: Request, body?: unknown): string {
  const bodySessionId =
    typeof body === 'object' && body !== null && !Array.isArray(body)
      ? normalizeSessionId((body as Record<string, unknown>).sessionId)
      : null;

  const headerSessionId = normalizeSessionId(request.headers.get('x-session-id'));
  const querySessionId = normalizeSessionId(new URL(request.url).searchParams.get('sessionId'));

  const sessionId = bodySessionId ?? headerSessionId ?? querySessionId;

  const ip =
    normalizeIp(parseForwardedFor(request.headers.get('x-forwarded-for'))) ??
    normalizeIp(request.headers.get('x-real-ip')) ??
    'unknown';

  if (sessionId) {
    return `${ip}|${sessionId}`;
  }

  return ip;
}

export async function enforceRateLimit(
  request: Request,
  scope: string,
  rule: RateLimitRule,
  body?: unknown,
  identityOverride?: string
): Promise<RateLimitDecision> {
  const identity = identityOverride ?? extractRequestIdentity(request, body);
  const key = `${scope}:${identity}`;
  const result = await checkRateLimit(key, rule);
  return { ok: result.allowed, result };
}

export function parsePositiveIntegerEnv(
  name: string,
  fallback: number,
  min: number,
  max: number
): number {
  const raw = process.env[name];
  if (!raw) {
    return fallback;
  }

  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return Math.min(Math.max(parsed, min), max);
}
