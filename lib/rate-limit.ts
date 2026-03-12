import { isRedisConfigured, redisEval } from '@/lib/redis';

export interface RateLimitRule {
  windowMs: number;
  max: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
}

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

interface RateLimitStore {
  entries: Map<string, RateLimitEntry>;
}

declare global {
  // eslint-disable-next-line no-var
  var __nanobananaRateLimitStore: RateLimitStore | undefined;
}

function getStore(): RateLimitStore {
  if (!globalThis.__nanobananaRateLimitStore) {
    globalThis.__nanobananaRateLimitStore = {
      entries: new Map<string, RateLimitEntry>(),
    };
  }

  return globalThis.__nanobananaRateLimitStore;
}

function pruneEntries(store: RateLimitStore, now: number): void {
  if (store.entries.size < 1000) {
    return;
  }

  for (const [key, entry] of Array.from(store.entries.entries())) {
    if (entry.resetAt <= now) {
      store.entries.delete(key);
    }
  }
}

const REDIS_RATE_LIMIT_PREFIX = 'nanobanana:ratelimit:v1';
const REDIS_RATE_LIMIT_LUA = `
local maxAllowed = tonumber(ARGV[1])
local windowMs = tonumber(ARGV[2])
local current = tonumber(redis.call('GET', KEYS[1]) or '0')

if current >= maxAllowed then
  local ttl = tonumber(redis.call('PTTL', KEYS[1]))
  if ttl == nil or ttl < 0 then
    redis.call('PEXPIRE', KEYS[1], windowMs)
    ttl = windowMs
  end
  return {0, current, ttl}
end

local next = tonumber(redis.call('INCR', KEYS[1]))
if next == 1 then
  redis.call('PEXPIRE', KEYS[1], windowMs)
end

local ttl = tonumber(redis.call('PTTL', KEYS[1]))
if ttl == nil or ttl < 0 then
  ttl = windowMs
end

return {1, next, ttl}
`;

function toRateLimitResult(params: {
  allowed: boolean;
  current: number;
  ttlMs: number;
  max: number;
}): RateLimitResult {
  const ttlMs = Math.max(params.ttlMs, 0);
  const now = Date.now();
  return {
    allowed: params.allowed,
    remaining: params.allowed ? Math.max(params.max - params.current, 0) : 0,
    resetAt: now + ttlMs,
    retryAfterSeconds: Math.max(Math.ceil(ttlMs / 1000), 1),
  };
}

async function checkRateLimitRedis(
  key: string,
  rule: RateLimitRule
): Promise<RateLimitResult | null> {
  const redisKey = `${REDIS_RATE_LIMIT_PREFIX}:${key}`;
  const raw = await redisEval({
    script: REDIS_RATE_LIMIT_LUA,
    keys: [redisKey],
    args: [rule.max, rule.windowMs],
  });

  if (!Array.isArray(raw) || raw.length < 3) {
    return null;
  }

  const allowed = Number(raw[0]) === 1;
  const current = Number.parseInt(String(raw[1] ?? '0'), 10);
  const ttlMs = Number.parseInt(String(raw[2] ?? `${rule.windowMs}`), 10);

  return toRateLimitResult({
    allowed,
    current: Number.isFinite(current) ? current : 0,
    ttlMs: Number.isFinite(ttlMs) ? ttlMs : rule.windowMs,
    max: rule.max,
  });
}

function checkRateLimitMemory(key: string, rule: RateLimitRule): RateLimitResult {
  const now = Date.now();
  const store = getStore();
  pruneEntries(store, now);

  const existing = store.entries.get(key);

  if (!existing || existing.resetAt <= now) {
    const resetAt = now + rule.windowMs;
    store.entries.set(key, { count: 1, resetAt });
    return {
      allowed: true,
      remaining: Math.max(rule.max - 1, 0),
      resetAt,
      retryAfterSeconds: Math.ceil(rule.windowMs / 1000),
    };
  }

  if (existing.count >= rule.max) {
    const retryAfterSeconds = Math.max(Math.ceil((existing.resetAt - now) / 1000), 1);
    return {
      allowed: false,
      remaining: 0,
      resetAt: existing.resetAt,
      retryAfterSeconds,
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(rule.max - existing.count, 0),
    resetAt: existing.resetAt,
    retryAfterSeconds: Math.max(Math.ceil((existing.resetAt - now) / 1000), 1),
  };
}

export async function checkRateLimit(
  key: string,
  rule: RateLimitRule
): Promise<RateLimitResult> {
  if (isRedisConfigured()) {
    try {
      const redisResult = await checkRateLimitRedis(key, rule);
      if (redisResult) {
        return redisResult;
      }
    } catch (error) {
      console.error('Redis rate limit failed, using in-memory fallback:', error);
    }
  }

  return checkRateLimitMemory(key, rule);
}
