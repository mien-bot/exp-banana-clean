import { sql } from '@vercel/postgres';
import { parseAnalysisResult, type AnalysisResult } from '@/lib/analysis';
import {
  SCHEMA_STATEMENTS,
  type AnalysisRecord,
  type GenerationRecord,
  type ProjectRecord,
  type UsageEventRecord,
} from '@/db/schema';

interface ProjectRow {
  id: string;
  session_id: string;
  title: string;
  created_at: Date | string;
}

interface AnalysisRow {
  id: string;
  project_id: string;
  analysis_json: unknown;
  source_image_url: string | null;
  created_at: Date | string;
}

interface GenerationRow {
  id: string;
  project_id: string;
  analysis_id: string | null;
  prompt_used: string;
  blob_url: string;
  created_at: Date | string;
}

interface UsageEventRow {
  id: string;
  day_key: string;
  scope: string;
  event_type: string;
  identity_key: string;
  session_id: string | null;
  project_id: string | null;
  analysis_id: string | null;
  generation_id: string | null;
  status_code: number | string;
  reason: string | null;
  tokens_in: number | string | null;
  tokens_out: number | string | null;
  cost_usd: number | string | null;
  metadata_json: unknown;
  created_at: Date | string;
}

interface UsageTotalsRow {
  scope: string;
  total_count: number | string;
  success_count: number | string;
  cache_hit_count: number | string;
  failure_count: number | string;
  unique_identities: number | string;
  tokens_in_total: number | string | null;
  tokens_out_total: number | string | null;
  cost_usd_total: number | string | null;
}

export interface ProjectSnapshot {
  project: ProjectRecord;
  analyses: AnalysisRecord[];
  generations: GenerationRecord[];
}

export interface CreateProjectInput {
  sessionId: string;
  title?: string;
}

export interface CreateAnalysisInput {
  projectId: string;
  analysis: AnalysisResult;
  sourceImageUrl?: string | null;
}

export interface CreateGenerationInput {
  id?: string;
  projectId: string;
  analysisId?: string | null;
  promptUsed: string;
  blobUrl: string;
}

export interface CreateUsageEventInput {
  id?: string;
  dayKey?: string;
  scope: string;
  eventType: string;
  identity: string;
  sessionId?: string | null;
  projectId?: string | null;
  analysisId?: string | null;
  generationId?: string | null;
  statusCode: number;
  reason?: string | null;
  tokensIn?: number | null;
  tokensOut?: number | null;
  costUsd?: number | null;
  metadata?: Record<string, unknown> | null;
}

export interface UsageTotalsRecord {
  scope: string;
  totalCount: number;
  successCount: number;
  cacheHitCount: number;
  failureCount: number;
  uniqueIdentities: number;
  tokensInTotal: number;
  tokensOutTotal: number;
  costUsdTotal: number;
}

let schemaReadyPromise: Promise<void> | null = null;

function toIsoString(value: Date | string): string {
  if (value instanceof Date) {
    return value.toISOString();
  }

  return new Date(value).toISOString();
}

function parseInteger(value: number | string | null | undefined): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.trunc(value);
  }

  const parsed = Number.parseInt(String(value ?? '0'), 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

function parseNumber(value: number | string | null | undefined): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  const parsed = Number.parseFloat(String(value ?? '0'));
  return Number.isFinite(parsed) ? parsed : 0;
}

function getUtcDayKey(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getUtcDayBounds(dayKey: string): { start: string; end: string } {
  const start = new Date(`${dayKey}T00:00:00.000Z`);
  if (Number.isNaN(start.getTime())) {
    throw new Error(`Invalid dayKey: ${dayKey}`);
  }

  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return {
    start: start.toISOString(),
    end: end.toISOString(),
  };
}

function mapProjectRow(row: ProjectRow): ProjectRecord {
  return {
    id: row.id,
    sessionId: row.session_id,
    title: row.title,
    createdAt: toIsoString(row.created_at),
  };
}

function mapAnalysisRow(row: AnalysisRow): AnalysisRecord {
  let payload: unknown = row.analysis_json;

  if (typeof payload === 'string') {
    try {
      payload = JSON.parse(payload);
    } catch {
      payload = null;
    }
  }

  const parsed = parseAnalysisResult(payload);
  if (!parsed.ok) {
    throw new Error(`Stored analysis payload is invalid: ${parsed.error}`);
  }

  return {
    id: row.id,
    projectId: row.project_id,
    analysis: parsed.value,
    sourceImageUrl: row.source_image_url,
    createdAt: toIsoString(row.created_at),
  };
}

function mapGenerationRow(row: GenerationRow): GenerationRecord {
  return {
    id: row.id,
    projectId: row.project_id,
    analysisId: row.analysis_id,
    promptUsed: row.prompt_used,
    blobUrl: row.blob_url,
    createdAt: toIsoString(row.created_at),
  };
}

function mapUsageEventRow(row: UsageEventRow): UsageEventRecord {
  let metadata: Record<string, unknown> | null = null;
  if (row.metadata_json && typeof row.metadata_json === 'object' && !Array.isArray(row.metadata_json)) {
    metadata = row.metadata_json as Record<string, unknown>;
  }

  return {
    id: row.id,
    dayKey: row.day_key,
    scope: row.scope,
    eventType: row.event_type,
    identity: row.identity_key,
    sessionId: row.session_id,
    projectId: row.project_id,
    analysisId: row.analysis_id,
    generationId: row.generation_id,
    statusCode: parseInteger(row.status_code),
    reason: row.reason,
    tokensIn: row.tokens_in === null ? null : parseInteger(row.tokens_in),
    tokensOut: row.tokens_out === null ? null : parseInteger(row.tokens_out),
    costUsd: row.cost_usd === null ? null : parseNumber(row.cost_usd),
    metadata,
    createdAt: toIsoString(row.created_at),
  };
}

function mapUsageTotalsRow(row: UsageTotalsRow): UsageTotalsRecord {
  return {
    scope: row.scope,
    totalCount: parseInteger(row.total_count),
    successCount: parseInteger(row.success_count),
    cacheHitCount: parseInteger(row.cache_hit_count),
    failureCount: parseInteger(row.failure_count),
    uniqueIdentities: parseInteger(row.unique_identities),
    tokensInTotal: parseInteger(row.tokens_in_total),
    tokensOutTotal: parseInteger(row.tokens_out_total),
    costUsdTotal: parseNumber(row.cost_usd_total),
  };
}

function normalizeTitle(value: unknown): string {
  if (typeof value !== 'string') {
    return 'Untitled Project';
  }

  const normalized = value.trim();
  if (!normalized) {
    return 'Untitled Project';
  }

  return normalized.slice(0, 120);
}

function assertDatabaseConfigured() {
  if (!isDatabaseConfigured()) {
    throw new Error('POSTGRES_URL is not configured.');
  }
}

export function isDatabaseConfigured(): boolean {
  return Boolean(
    process.env.POSTGRES_URL ||
      process.env.POSTGRES_PRISMA_URL ||
      process.env.POSTGRES_URL_NON_POOLING
  );
}

export async function ensureDatabaseReady(): Promise<void> {
  assertDatabaseConfigured();

  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      for (const statement of SCHEMA_STATEMENTS) {
        await sql.query(statement);
      }
    })().catch((error) => {
      schemaReadyPromise = null;
      throw error;
    });
  }

  await schemaReadyPromise;
}

export async function createProject(input: CreateProjectInput): Promise<ProjectRecord> {
  await ensureDatabaseReady();

  const projectId = crypto.randomUUID();
  const title = normalizeTitle(input.title);

  const result = await sql<ProjectRow>`
    INSERT INTO projects (id, session_id, title)
    VALUES (${projectId}, ${input.sessionId}, ${title})
    RETURNING id, session_id, title, created_at
  `;

  const row = result.rows[0];
  if (!row) {
    throw new Error('Project insert failed.');
  }

  return mapProjectRow(row);
}

export async function listProjects(sessionId: string): Promise<ProjectRecord[]> {
  await ensureDatabaseReady();

  const result = await sql<ProjectRow>`
    SELECT id, session_id, title, created_at
    FROM projects
    WHERE session_id = ${sessionId}
    ORDER BY created_at DESC
    LIMIT 100
  `;

  return result.rows.map(mapProjectRow);
}

export async function getProjectByIdForSession(
  projectId: string,
  sessionId: string
): Promise<ProjectRecord | null> {
  await ensureDatabaseReady();

  const result = await sql<ProjectRow>`
    SELECT id, session_id, title, created_at
    FROM projects
    WHERE id = ${projectId} AND session_id = ${sessionId}
    LIMIT 1
  `;

  const row = result.rows[0];
  return row ? mapProjectRow(row) : null;
}

export async function createAnalysis(input: CreateAnalysisInput): Promise<AnalysisRecord> {
  await ensureDatabaseReady();

  const analysisId = crypto.randomUUID();
  const serialized = JSON.stringify(input.analysis);

  const result = await sql<AnalysisRow>`
    INSERT INTO analyses (id, project_id, analysis_json, source_image_url)
    VALUES (${analysisId}, ${input.projectId}, ${serialized}::jsonb, ${input.sourceImageUrl ?? null})
    RETURNING id, project_id, analysis_json, source_image_url, created_at
  `;

  const row = result.rows[0];
  if (!row) {
    throw new Error('Analysis insert failed.');
  }

  return mapAnalysisRow(row);
}

export async function listProjectAnalyses(projectId: string): Promise<AnalysisRecord[]> {
  await ensureDatabaseReady();

  const result = await sql<AnalysisRow>`
    SELECT id, project_id, analysis_json, source_image_url, created_at
    FROM analyses
    WHERE project_id = ${projectId}
    ORDER BY created_at DESC
    LIMIT 200
  `;

  return result.rows.map(mapAnalysisRow);
}

export async function createGeneration(input: CreateGenerationInput): Promise<GenerationRecord> {
  await ensureDatabaseReady();

  const generationId = input.id ?? crypto.randomUUID();
  const promptUsed = input.promptUsed.trim();

  if (!promptUsed) {
    throw new Error('promptUsed cannot be empty.');
  }

  const result = await sql<GenerationRow>`
    INSERT INTO generations (id, project_id, analysis_id, prompt_used, blob_url)
    VALUES (${generationId}, ${input.projectId}, ${input.analysisId ?? null}, ${promptUsed}, ${input.blobUrl})
    RETURNING id, project_id, analysis_id, prompt_used, blob_url, created_at
  `;

  const row = result.rows[0];
  if (!row) {
    throw new Error('Generation insert failed.');
  }

  return mapGenerationRow(row);
}

export async function listProjectGenerations(projectId: string): Promise<GenerationRecord[]> {
  await ensureDatabaseReady();

  const result = await sql<GenerationRow>`
    SELECT id, project_id, analysis_id, prompt_used, blob_url, created_at
    FROM generations
    WHERE project_id = ${projectId}
    ORDER BY created_at DESC
    LIMIT 500
  `;

  return result.rows.map(mapGenerationRow);
}

export async function getProjectSnapshot(
  projectId: string,
  sessionId: string
): Promise<ProjectSnapshot | null> {
  const project = await getProjectByIdForSession(projectId, sessionId);
  if (!project) {
    return null;
  }

  const [analyses, generations] = await Promise.all([
    listProjectAnalyses(projectId),
    listProjectGenerations(projectId),
  ]);

  return { project, analyses, generations };
}

export async function createUsageEvent(
  input: CreateUsageEventInput
): Promise<UsageEventRecord> {
  await ensureDatabaseReady();

  const eventId = input.id ?? crypto.randomUUID();
  const dayKey = input.dayKey ?? getUtcDayKey(new Date());
  const identity = input.identity.trim().slice(0, 256);

  if (!identity) {
    throw new Error('identity is required for usage events.');
  }

  const metadata = input.metadata ?? null;
  const result = await sql<UsageEventRow>`
    INSERT INTO usage_events (
      id,
      day_key,
      scope,
      event_type,
      identity_key,
      session_id,
      project_id,
      analysis_id,
      generation_id,
      status_code,
      reason,
      tokens_in,
      tokens_out,
      cost_usd,
      metadata_json
    )
    VALUES (
      ${eventId},
      ${dayKey},
      ${input.scope},
      ${input.eventType},
      ${identity},
      ${input.sessionId ?? null},
      ${input.projectId ?? null},
      ${input.analysisId ?? null},
      ${input.generationId ?? null},
      ${Math.trunc(input.statusCode)},
      ${input.reason ?? null},
      ${input.tokensIn ?? null},
      ${input.tokensOut ?? null},
      ${input.costUsd ?? null},
      ${metadata ? JSON.stringify(metadata) : null}::jsonb
    )
    RETURNING
      id,
      day_key,
      scope,
      event_type,
      identity_key,
      session_id,
      project_id,
      analysis_id,
      generation_id,
      status_code,
      reason,
      tokens_in,
      tokens_out,
      cost_usd,
      metadata_json,
      created_at
  `;

  const row = result.rows[0];
  if (!row) {
    throw new Error('Usage event insert failed.');
  }

  return mapUsageEventRow(row);
}

export async function recordUsageEvent(
  input: CreateUsageEventInput
): Promise<UsageEventRecord | null> {
  if (!isDatabaseConfigured()) {
    return null;
  }

  try {
    return await createUsageEvent(input);
  } catch (error) {
    console.error('Usage event logging failed:', error);
    return null;
  }
}

export async function getUsageTotals(params: {
  dayKey: string;
  scopes?: string[];
}): Promise<UsageTotalsRecord[]> {
  await ensureDatabaseReady();

  const bounds = getUtcDayBounds(params.dayKey);
  const scopes = params.scopes?.filter((scope) => scope.trim().length > 0) ?? [];
  const hasScopes = scopes.length > 0;

  const result = await sql.query<UsageTotalsRow>(
    `
      SELECT
        scope,
        COUNT(*)::int AS total_count,
        COUNT(*) FILTER (WHERE status_code < 400)::int AS success_count,
        COUNT(*) FILTER (WHERE event_type = 'cache_hit')::int AS cache_hit_count,
        COUNT(*) FILTER (WHERE status_code >= 400)::int AS failure_count,
        COUNT(DISTINCT identity_key)::int AS unique_identities,
        COALESCE(SUM(tokens_in), 0)::bigint AS tokens_in_total,
        COALESCE(SUM(tokens_out), 0)::bigint AS tokens_out_total,
        COALESCE(SUM(cost_usd), 0)::numeric AS cost_usd_total
      FROM usage_events
      WHERE day_key = $1
        AND created_at >= $2::timestamptz
        AND created_at < $3::timestamptz
        AND ($4::boolean = false OR scope = ANY($5::text[]))
      GROUP BY scope
      ORDER BY scope ASC
    `,
    [params.dayKey, bounds.start, bounds.end, hasScopes, scopes]
  );

  return result.rows.map(mapUsageTotalsRow);
}

export async function listRecentUsageFailures(params: {
  dayKey: string;
  scopes?: string[];
  limit?: number;
}): Promise<UsageEventRecord[]> {
  await ensureDatabaseReady();

  const bounds = getUtcDayBounds(params.dayKey);
  const scopes = params.scopes?.filter((scope) => scope.trim().length > 0) ?? [];
  const hasScopes = scopes.length > 0;
  const limit = Math.min(Math.max(params.limit ?? 20, 1), 200);

  const result = await sql.query<UsageEventRow>(
    `
      SELECT
        id,
        day_key,
        scope,
        event_type,
        identity_key,
        session_id,
        project_id,
        analysis_id,
        generation_id,
        status_code,
        reason,
        tokens_in,
        tokens_out,
        cost_usd,
        metadata_json,
        created_at
      FROM usage_events
      WHERE day_key = $1
        AND created_at >= $2::timestamptz
        AND created_at < $3::timestamptz
        AND status_code >= 400
        AND ($4::boolean = false OR scope = ANY($5::text[]))
      ORDER BY created_at DESC
      LIMIT $6
    `,
    [params.dayKey, bounds.start, bounds.end, hasScopes, scopes, limit]
  );

  return result.rows.map(mapUsageEventRow);
}
