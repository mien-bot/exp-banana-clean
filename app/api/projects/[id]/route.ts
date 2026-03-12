import { NextResponse } from 'next/server';
import { getProjectSnapshot, isDatabaseConfigured } from '@/lib/db';
import { getSessionIdFromRequest, normalizeIdentifier } from '@/lib/session';

interface RouteContext {
  params: Promise<{ id: string }>;
}

function toErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }

  return 'Server error';
}

export async function GET(request: Request, context: RouteContext) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'Database not configured. Add POSTGRES_URL.' },
      { status: 500 }
    );
  }

  const sessionId = getSessionIdFromRequest(request);
  if (!sessionId) {
    return NextResponse.json(
      { error: 'sessionId is required (query ?sessionId= or x-session-id header).' },
      { status: 400 }
    );
  }

  const params = await context.params;
  const projectId = normalizeIdentifier(params.id);
  if (!projectId) {
    return NextResponse.json({ error: 'Invalid project id.' }, { status: 400 });
  }

  try {
    const snapshot = await getProjectSnapshot(projectId, sessionId);
    if (!snapshot) {
      return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
    }

    return NextResponse.json(snapshot);
  } catch (error) {
    console.error('Project detail error:', error);
    return NextResponse.json({ error: toErrorMessage(error) }, { status: 500 });
  }
}

