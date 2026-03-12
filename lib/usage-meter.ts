import { createHash } from 'crypto';
import {
  isRedisConfigured,
  redisCommand,
  redisEval,
  redisPipeline,
} from '@/lib/redis';

export type UsageScope = 'analyze' | 'generate' | string;

export interface UsageDecision {
  allowed: boolean;
  reason: 'ok' | 'global_daily_cap' | 'identity_daily_cap';
  dayKey: string;
  resetAt: number;
  globalUsed: number;
  identityUsed: number;
  globalRemaining: number | null;
  identityRemaining: number | null;
}

interface ScopeUsageState {
  globalCount: number;
  identityCounts: Map<string, number>;
}

interface UsageStore {
  dayKey: string;
  resetAt: number;
  scopes: Map<string, ScopeUsageState>;
}

export interface UsageSnapshotScope {
  scope: string;
  globalCount: number;
  uniqueIdentities: number;
}

export interface UsageSnapshot {
  dayKey: string;
  resetAt: number;
  scopes: UsageSnapshotScope[];
}

declare global {
  // eslint-disable-next-line no-var
  var __nanobananaUsageStore: UsageStore | undefined;
}

const REDIS_USAGE_PREFIX = 'nanobanana:usage:v1';
const REDIS_USAGE_LUA = `
local globalMax = tonumber(ARGV[1])
local identityMax = tonumber(ARGV[2])
local ttlMs = tonumber(ARGV[3])
local scope = ARGV[4]
local identityHash = ARGV[5]

local globalUsed = tonumber(redis.call('GET', KEYS[1]) or '0')
local identityUsed = tonumber(redis.call('GET', KEYS[2]) or '0')

if identityMax > 0 and identityUsed >= identityMax then
  return {0, "identity_daily_cap", globalUsed, identityUsed}
end

if globalMax > 0 and globalUsed >= globalMax then
  return {0, "global_daily_cap", globalUsed, identityUsed}
end

local nextGlobal = tonumber(redis.call('INCR', KEYS[1]))
if nextGlobal == 1 then
  redis.call('PEXPIRE', KEYS[1], ttlMs)
end

local nextIdentity = tonumber(redis.call('INCR', KEYS[2]))
if nextIdentity == 1 then
  redis.call('PEXPIRE', KEYS[2], ttlMs)
end

redis.call('SADD', KEYS[3], scope)
redis.call('PEXPIRE', KEYS[3], ttlMs)
redis.call('PFADD', KEYS[4], identityHash)
redis.call('PEXPIRE', KEYS[4], ttlMs)

return {1, "ok", nextGlobal, nextIdentity}
`;

function getUtcDayKey(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getNextUtcMidnightMs(date: Date): number {
  return Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate() + 1,
    0,
    0,
    0,
    0
  );
}

function createStore(now: Date): UsageStore {
  return {
    dayKey: getUtcDayKey(now),
    resetAt: getNextUtcMidnightMs(now),
    scopes: new Map<string, ScopeUsageState>(),
  };
}

function getStore(nowMs: number): UsageStore {
  const now = new Date(nowMs);

  if (!globalThis.__nanobananaUsageStore) {
    globalThis.__nanobananaUsageStore = createStore(now);
    return globalThis.__nanobananaUsageStore;
  }

  const existing = globalThis.__nanobananaUsageStore;
  const dayKey = getUtcDayKey(now);
  if (existing.dayKey !== dayKey) {
    globalThis.__nanobananaUsageStore = createStore(now);
  }

  return globalThis.__nanobananaUsageStore;
}

function getScopeState(store: UsageStore, scope: string): ScopeUsageState {
  const existing = store.scopes.get(scope);
  if (existing) {
    return existing;
  }

  const created: ScopeUsageState = {
    globalCount: 0,
    identityCounts: new Map<string, number>(),
  };
  store.scopes.set(scope, created);
  return created;
}

function remaining(used: number, max: number): number | null {
  if (max <= 0) {
    return null;
  }

  return Math.max(max - used, 0);
}

function identityDigest(identity: string): string {
  return createHash('sha256').update(identity).digest('hex');
}

function getRedisKeys(dayKey: string, scope: string, identityHash: string) {
  return {
    global: `${REDIS_USAGE_PREFIX}:${dayKey}:${scope}:global`,
    identity: `${REDIS_USAGE_PREFIX}:${dayKey}:${scope}:identity:${identityHash}`,
    scopes: `${REDIS_USAGE_PREFIX}:${dayKey}:scopes`,
    uniqueIdentities: `${REDIS_USAGE_PREFIX}:${dayKey}:${scope}:identities`,
  };
}

function toUsageDecision(params: {
  allowed: boolean;
  reason: UsageDecision['reason'];
  dayKey: string;
  resetAt: number;
  globalUsed: number;
  identityUsed: number;
  globalDailyMax: number;
  identityDailyMax: number;
}): UsageDecision {
  return {
    allowed: params.allowed,
    reason: params.reason,
    dayKey: params.dayKey,
    resetAt: params.resetAt,
    globalUsed: params.globalUsed,
    identityUsed: params.identityUsed,
    globalRemaining: remaining(params.globalUsed, params.globalDailyMax),
    identityRemaining: remaining(params.identityUsed, params.identityDailyMax),
  };
}

async function consumeDailyUsageRedis(params: {
  scope: UsageScope;
  identity: string;
  globalDailyMax: number;
  identityDailyMax: number;
}): Promise<UsageDecision | null> {
  const nowMs = Date.now();
  const now = new Date(nowMs);
  const dayKey = getUtcDayKey(now);
  const resetAt = getNextUtcMidnightMs(now);
  const ttlMs = Math.max(resetAt - nowMs, 1_000);
  const identityHash = identityDigest(params.identity);
  const keys = getRedisKeys(dayKey, params.scope, identityHash);

  const raw = await redisEval({
    script: REDIS_USAGE_LUA,
    keys: [keys.global, keys.identity, keys.scopes, keys.uniqueIdentities],
    args: [
      params.globalDailyMax,
      params.identityDailyMax,
      ttlMs,
      params.scope,
      identityHash,
    ],
  });

  if (!Array.isArray(raw) || raw.length < 4) {
    return null;
  }

  const allowed = Number(raw[0]) === 1;
  const reasonRaw = String(raw[1] ?? 'ok');
  const reason: UsageDecision['reason'] =
    reasonRaw === 'identity_daily_cap'
      ? 'identity_daily_cap'
      : reasonRaw === 'global_daily_cap'
        ? 'global_daily_cap'
        : 'ok';
  const globalUsed = Number.parseInt(String(raw[2] ?? '0'), 10);
  const identityUsed = Number.parseInt(String(raw[3] ?? '0'), 10);

  return toUsageDecision({
    allowed,
    reason,
    dayKey,
    resetAt,
    globalUsed: Number.isFinite(globalUsed) ? globalUsed : 0,
    identityUsed: Number.isFinite(identityUsed) ? identityUsed : 0,
    globalDailyMax: params.globalDailyMax,
    identityDailyMax: params.identityDailyMax,
  });
}

function consumeDailyUsageMemory(params: {
  scope: UsageScope;
  identity: string;
  globalDailyMax: number;
  identityDailyMax: number;
}): UsageDecision {
  const nowMs = Date.now();
  const store = getStore(nowMs);
  const state = getScopeState(store, params.scope);

  const identityUsed = state.identityCounts.get(params.identity) ?? 0;
  const globalUsed = state.globalCount;

  if (params.identityDailyMax > 0 && identityUsed >= params.identityDailyMax) {
    return toUsageDecision({
      allowed: false,
      reason: 'identity_daily_cap',
      dayKey: store.dayKey,
      resetAt: store.resetAt,
      globalUsed,
      identityUsed,
      globalDailyMax: params.globalDailyMax,
      identityDailyMax: params.identityDailyMax,
    });
  }

  if (params.globalDailyMax > 0 && globalUsed >= params.globalDailyMax) {
    return toUsageDecision({
      allowed: false,
      reason: 'global_daily_cap',
      dayKey: store.dayKey,
      resetAt: store.resetAt,
      globalUsed,
      identityUsed,
      globalDailyMax: params.globalDailyMax,
      identityDailyMax: params.identityDailyMax,
    });
  }

  const nextGlobal = globalUsed + 1;
  const nextIdentity = identityUsed + 1;
  state.globalCount = nextGlobal;
  state.identityCounts.set(params.identity, nextIdentity);

  return toUsageDecision({
    allowed: true,
    reason: 'ok',
    dayKey: store.dayKey,
    resetAt: store.resetAt,
    globalUsed: nextGlobal,
    identityUsed: nextIdentity,
    globalDailyMax: params.globalDailyMax,
    identityDailyMax: params.identityDailyMax,
  });
}

async function getDailyUsageSnapshotRedis(scopes?: string[]): Promise<UsageSnapshot | null> {
  const now = new Date();
  const dayKey = getUtcDayKey(now);
  const resetAt = getNextUtcMidnightMs(now);
  const scopesKey = `${REDIS_USAGE_PREFIX}:${dayKey}:scopes`;

  let targetScopes = scopes && scopes.length > 0 ? scopes : [];
  if (targetScopes.length === 0) {
    const members = await redisCommand(['SMEMBERS', scopesKey]);
    if (Array.isArray(members)) {
      targetScopes = members
        .map((member) => String(member ?? '').trim())
        .filter((value) => value.length > 0);
    }
  }

  if (targetScopes.length === 0) {
    return {
      dayKey,
      resetAt,
      scopes: [],
    };
  }

  const pipelineCommands: (string | number)[][] = [];
  for (const scope of targetScopes) {
    const keys = getRedisKeys(dayKey, scope, 'unused');
    pipelineCommands.push(['GET', keys.global]);
    pipelineCommands.push(['PFCOUNT', keys.uniqueIdentities]);
  }

  const pipelineResults = await redisPipeline(pipelineCommands);
  if (!pipelineResults) {
    return null;
  }

  const snapshotScopes: UsageSnapshotScope[] = [];
  for (let index = 0; index < targetScopes.length; index += 1) {
    const globalRaw = pipelineResults[index * 2];
    const uniqueRaw = pipelineResults[index * 2 + 1];
    const globalCount = Number.parseInt(String(globalRaw ?? '0'), 10);
    const uniqueIdentities = Number.parseInt(String(uniqueRaw ?? '0'), 10);
    snapshotScopes.push({
      scope: targetScopes[index],
      globalCount: Number.isFinite(globalCount) ? globalCount : 0,
      uniqueIdentities: Number.isFinite(uniqueIdentities) ? uniqueIdentities : 0,
    });
  }

  return {
    dayKey,
    resetAt,
    scopes: snapshotScopes,
  };
}

function getDailyUsageSnapshotMemory(scopes?: string[]): UsageSnapshot {
  const store = getStore(Date.now());
  const targetScopes =
    scopes && scopes.length > 0 ? scopes : Array.from(store.scopes.keys());

  const snapshotScopes: UsageSnapshotScope[] = targetScopes.map((scope) => {
    const state = store.scopes.get(scope);
    return {
      scope,
      globalCount: state?.globalCount ?? 0,
      uniqueIdentities: state?.identityCounts.size ?? 0,
    };
  });

  return {
    dayKey: store.dayKey,
    resetAt: store.resetAt,
    scopes: snapshotScopes,
  };
}

export async function consumeDailyUsage(params: {
  scope: UsageScope;
  identity: string;
  globalDailyMax: number;
  identityDailyMax: number;
}): Promise<UsageDecision> {
  if (isRedisConfigured()) {
    try {
      const redisDecision = await consumeDailyUsageRedis(params);
      if (redisDecision) {
        return redisDecision;
      }
    } catch (error) {
      console.error('Redis daily usage check failed, using in-memory fallback:', error);
    }
  }

  return consumeDailyUsageMemory(params);
}

export async function getDailyUsageSnapshot(scopes?: string[]): Promise<UsageSnapshot> {
  if (isRedisConfigured()) {
    try {
      const redisSnapshot = await getDailyUsageSnapshotRedis(scopes);
      if (redisSnapshot) {
        return redisSnapshot;
      }
    } catch (error) {
      console.error('Redis usage snapshot failed, using in-memory fallback:', error);
    }
  }

  return getDailyUsageSnapshotMemory(scopes);
}
