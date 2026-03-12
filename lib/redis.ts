type RedisPrimitive = string | number | null;
type RedisCommandArgument = string | number;

interface RedisSuccessResponse {
  result: unknown;
}

interface RedisErrorResponse {
  error: string;
}

interface RedisPipelineItem {
  result?: unknown;
  error?: string;
}

const UPSTASH_URL = process.env.UPSTASH_REDIS_REST_URL?.trim() ?? '';
const UPSTASH_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN?.trim() ?? '';

function canUseRedis(): boolean {
  return UPSTASH_URL.length > 0 && UPSTASH_TOKEN.length > 0;
}

function toCommandValue(value: RedisCommandArgument): string {
  return typeof value === 'number' ? String(value) : value;
}

async function postRedisCommand(
  path: string,
  payload: unknown
): Promise<RedisSuccessResponse | RedisErrorResponse> {
  const response = await fetch(`${UPSTASH_URL}${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${UPSTASH_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
    cache: 'no-store',
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Redis command failed (${response.status}): ${text}`);
  }

  const data: unknown = await response.json();
  if (!data || typeof data !== 'object') {
    throw new Error('Redis command returned invalid JSON.');
  }

  if ('error' in data && typeof (data as RedisErrorResponse).error === 'string') {
    return { error: (data as RedisErrorResponse).error };
  }

  if (!('result' in data)) {
    throw new Error('Redis command response missing result.');
  }

  return data as RedisSuccessResponse;
}

export function isRedisConfigured(): boolean {
  return canUseRedis();
}

export async function redisCommand(
  command: RedisCommandArgument[]
): Promise<unknown | null> {
  if (!canUseRedis()) {
    return null;
  }

  const payload = command.map(toCommandValue);
  const data = await postRedisCommand('', payload);
  if ('error' in data) {
    throw new Error(`Redis error: ${data.error}`);
  }

  return data.result ?? null;
}

export async function redisPipeline(
  commands: RedisCommandArgument[][]
): Promise<(unknown | null)[] | null> {
  if (!canUseRedis()) {
    return null;
  }

  const payload = commands.map((command) => command.map(toCommandValue));
  const data = await postRedisCommand('/pipeline', payload);
  if ('error' in data) {
    throw new Error(`Redis pipeline error: ${data.error}`);
  }

  if (!Array.isArray(data.result)) {
    throw new Error('Redis pipeline result is not an array.');
  }

  const parsed: (unknown | null)[] = [];
  for (const item of data.result as unknown[]) {
    if (!item || typeof item !== 'object') {
      parsed.push(null);
      continue;
    }

    const typed = item as RedisPipelineItem;
    if (typed.error) {
      throw new Error(`Redis pipeline item error: ${typed.error}`);
    }

    parsed.push(typed.result ?? null);
  }

  return parsed;
}

export async function redisEval(params: {
  script: string;
  keys: string[];
  args: RedisCommandArgument[];
}): Promise<unknown | null> {
  const command: RedisCommandArgument[] = [
    'EVAL',
    params.script,
    params.keys.length,
    ...params.keys,
    ...params.args,
  ];

  return redisCommand(command);
}

export async function redisGetString(key: string): Promise<string | null> {
  const result = await redisCommand(['GET', key]);
  if (typeof result !== 'string') {
    return null;
  }

  return result;
}

export async function redisSetString(params: {
  key: string;
  value: string;
  ttlMs?: number;
}): Promise<void> {
  if (!canUseRedis()) {
    return;
  }

  const command: RedisCommandArgument[] = ['SET', params.key, params.value];
  if (params.ttlMs && params.ttlMs > 0) {
    command.push('PX', Math.floor(params.ttlMs));
  }

  await redisCommand(command);
}

export async function redisIncrementBy(params: {
  key: string;
  amount?: number;
  ttlMs?: number;
}): Promise<number | null> {
  if (!canUseRedis()) {
    return null;
  }

  const delta = params.amount ?? 1;
  const next = await redisCommand(['INCRBY', params.key, delta]);
  if (params.ttlMs && params.ttlMs > 0) {
    await redisCommand(['PEXPIRE', params.key, Math.floor(params.ttlMs), 'NX']);
  }

  const parsed = typeof next === 'number' ? next : Number.parseInt(String(next ?? ''), 10);
  return Number.isFinite(parsed) ? parsed : null;
}

export async function redisPfAdd(key: string, value: string): Promise<void> {
  if (!canUseRedis()) {
    return;
  }

  await redisCommand(['PFADD', key, value]);
}

export async function redisPfCount(key: string): Promise<number> {
  const result = await redisCommand(['PFCOUNT', key]);
  const parsed =
    typeof result === 'number' ? result : Number.parseInt(String(result ?? '0'), 10);
  return Number.isFinite(parsed) ? parsed : 0;
}
