import { createHash } from 'crypto';
import { parseAnalysisResult, type AnalysisResult } from '@/lib/analysis';
import {
  isRedisConfigured,
  redisGetString,
  redisSetString,
} from '@/lib/redis';

interface CacheEntry {
  value: AnalysisResult;
  expiresAt: number;
}

interface AnalysisCacheStore {
  entries: Map<string, CacheEntry>;
}

declare global {
  // eslint-disable-next-line no-var
  var __nanobananaAnalysisCache: AnalysisCacheStore | undefined;
}

const DEFAULT_TTL_MS = 1000 * 60 * 60 * 12;
const MAX_ENTRIES = 1000;
const REDIS_CACHE_PREFIX = 'nanobanana:analysis-cache:v1';

function getStore(): AnalysisCacheStore {
  if (!globalThis.__nanobananaAnalysisCache) {
    globalThis.__nanobananaAnalysisCache = {
      entries: new Map<string, CacheEntry>(),
    };
  }

  return globalThis.__nanobananaAnalysisCache;
}

function cleanup(store: AnalysisCacheStore, now: number): void {
  for (const [key, entry] of Array.from(store.entries.entries())) {
    if (entry.expiresAt <= now) {
      store.entries.delete(key);
    }
  }

  if (store.entries.size <= MAX_ENTRIES) {
    return;
  }

  const entriesByExpiry = Array.from(store.entries.entries()).sort(
    (a, b) => a[1].expiresAt - b[1].expiresAt
  );
  const excess = store.entries.size - MAX_ENTRIES;
  for (let i = 0; i < excess; i += 1) {
    const key = entriesByExpiry[i]?.[0];
    if (key) {
      store.entries.delete(key);
    }
  }
}

export function createAnalysisCacheKey(input: {
  model: string;
  schemaVersion: string;
  imageBase64Data: string;
}): string {
  const digest = createHash('sha256').update(input.imageBase64Data).digest('hex');
  return `${input.model}:${input.schemaVersion}:${digest}`;
}

async function getCachedAnalysisRedis(key: string): Promise<AnalysisResult | null> {
  const redisKey = `${REDIS_CACHE_PREFIX}:${key}`;
  const raw = await redisGetString(redisKey);
  if (!raw) {
    return null;
  }

  try {
    const parsed = parseAnalysisResult(JSON.parse(raw));
    return parsed.ok ? parsed.value : null;
  } catch {
    return null;
  }
}

function getCachedAnalysisMemory(key: string): AnalysisResult | null {
  const store = getStore();
  const now = Date.now();
  cleanup(store, now);

  const entry = store.entries.get(key);
  if (!entry) {
    return null;
  }

  if (entry.expiresAt <= now) {
    store.entries.delete(key);
    return null;
  }

  return entry.value;
}

async function setCachedAnalysisRedis(
  key: string,
  value: AnalysisResult,
  ttlMs: number
): Promise<void> {
  const redisKey = `${REDIS_CACHE_PREFIX}:${key}`;
  await redisSetString({
    key: redisKey,
    value: JSON.stringify(value),
    ttlMs: Math.max(ttlMs, 1000 * 60),
  });
}

function setCachedAnalysisMemory(
  key: string,
  value: AnalysisResult,
  ttlMs: number = DEFAULT_TTL_MS
): void {
  const store = getStore();
  const now = Date.now();
  cleanup(store, now);

  const expiresAt = now + Math.max(ttlMs, 1000 * 60);
  store.entries.set(key, { value, expiresAt });
}

export async function getCachedAnalysis(key: string): Promise<AnalysisResult | null> {
  if (isRedisConfigured()) {
    try {
      const redisValue = await getCachedAnalysisRedis(key);
      if (redisValue) {
        return redisValue;
      }
    } catch (error) {
      console.error('Redis analysis cache read failed, using in-memory fallback:', error);
    }
  }

  return getCachedAnalysisMemory(key);
}

export async function setCachedAnalysis(
  key: string,
  value: AnalysisResult,
  ttlMs: number = DEFAULT_TTL_MS
): Promise<void> {
  if (isRedisConfigured()) {
    try {
      await setCachedAnalysisRedis(key, value, ttlMs);
      return;
    } catch (error) {
      console.error('Redis analysis cache write failed, using in-memory fallback:', error);
    }
  }

  setCachedAnalysisMemory(key, value, ttlMs);
}
