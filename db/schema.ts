import type { AnalysisResult } from '@/lib/analysis';

export interface ProjectRecord {
  id: string;
  sessionId: string;
  title: string;
  createdAt: string;
}

export interface AnalysisRecord {
  id: string;
  projectId: string;
  analysis: AnalysisResult;
  sourceImageUrl: string | null;
  createdAt: string;
}

export interface GenerationRecord {
  id: string;
  projectId: string;
  analysisId: string | null;
  promptUsed: string;
  blobUrl: string;
  createdAt: string;
}

export interface UsageEventRecord {
  id: string;
  dayKey: string;
  scope: string;
  eventType: string;
  identity: string;
  sessionId: string | null;
  projectId: string | null;
  analysisId: string | null;
  generationId: string | null;
  statusCode: number;
  reason: string | null;
  tokensIn: number | null;
  tokensOut: number | null;
  costUsd: number | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export const SCHEMA_STATEMENTS: string[] = [
  `
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      title TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `,
  `
    CREATE INDEX IF NOT EXISTS projects_session_created_at_idx
    ON projects (session_id, created_at DESC)
  `,
  `
    CREATE TABLE IF NOT EXISTS analyses (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      analysis_json JSONB NOT NULL,
      source_image_url TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `,
  `
    CREATE INDEX IF NOT EXISTS analyses_project_created_at_idx
    ON analyses (project_id, created_at DESC)
  `,
  `
    CREATE TABLE IF NOT EXISTS generations (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      analysis_id TEXT REFERENCES analyses(id) ON DELETE SET NULL,
      prompt_used TEXT NOT NULL,
      blob_url TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `,
  `
    CREATE INDEX IF NOT EXISTS generations_project_created_at_idx
    ON generations (project_id, created_at DESC)
  `,
  `
    CREATE TABLE IF NOT EXISTS usage_events (
      id TEXT PRIMARY KEY,
      day_key TEXT NOT NULL,
      scope TEXT NOT NULL,
      event_type TEXT NOT NULL,
      identity_key TEXT NOT NULL,
      session_id TEXT,
      project_id TEXT,
      analysis_id TEXT,
      generation_id TEXT,
      status_code INTEGER NOT NULL,
      reason TEXT,
      tokens_in INTEGER,
      tokens_out INTEGER,
      cost_usd NUMERIC(12, 6),
      metadata_json JSONB,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `,
  `
    CREATE INDEX IF NOT EXISTS usage_events_day_scope_created_at_idx
    ON usage_events (day_key, scope, created_at DESC)
  `,
  `
    CREATE INDEX IF NOT EXISTS usage_events_day_status_created_at_idx
    ON usage_events (day_key, status_code, created_at DESC)
  `,
  `
    CREATE INDEX IF NOT EXISTS usage_events_project_created_at_idx
    ON usage_events (project_id, created_at DESC)
  `,
];
