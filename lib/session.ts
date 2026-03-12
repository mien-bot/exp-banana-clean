const SESSION_ID_PATTERN = /^[A-Za-z0-9_-]{8,128}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function normalizeSessionId(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }

  const normalized = value.trim();
  if (!normalized) {
    return null;
  }

  if (!SESSION_ID_PATTERN.test(normalized)) {
    return null;
  }

  return normalized;
}

export function normalizeIdentifier(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }

  const normalized = value.trim();
  if (!normalized) {
    return null;
  }

  if (normalized.length > 128) {
    return null;
  }

  return normalized;
}

export function getSessionIdFromRequest(request: Request, body?: unknown): string | null {
  if (isRecord(body)) {
    const bodySessionId = normalizeSessionId(body.sessionId);
    if (bodySessionId) {
      return bodySessionId;
    }
  }

  const headerSessionId = normalizeSessionId(request.headers.get('x-session-id'));
  if (headerSessionId) {
    return headerSessionId;
  }

  const url = new URL(request.url);
  const querySessionId = normalizeSessionId(url.searchParams.get('sessionId'));
  if (querySessionId) {
    return querySessionId;
  }

  return null;
}

export function resolveSessionId(request: Request, body?: unknown): string {
  return getSessionIdFromRequest(request, body) ?? crypto.randomUUID();
}

