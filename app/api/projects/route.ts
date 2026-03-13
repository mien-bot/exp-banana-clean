import { NextResponse } from 'next/server';
import { createProject, isDatabaseConfigured, listProjects } from '@/lib/db';
import { getSessionIdFromRequest, resolveSessionId } from '@/lib/session';

function toErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }

  return 'Server error';
}

function parseTitle(body: unknown): string | undefined {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return undefined;
  }

  const value = (body as Record<string, unknown>).title;
  return typeof value === 'string' ? value : undefined;
}

export async function GET(request: Request) {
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

  try {
    const projects = await listProjects(sessionId);
    return NextResponse.json({ sessionId, projects });
  } catch (error) {
    console.error('Projects list error:', error);
    // Return empty list instead of error when DB is unreachable
    return NextResponse.json({ sessionId, projects: [] });
  }
}

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'Database not configured. Add POSTGRES_URL.' },
      { status: 500 }
    );
  }

  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }

  const sessionId = resolveSessionId(request, body);
  const title = parseTitle(body);

  try {
    const project = await createProject({ sessionId, title });
    return NextResponse.json({ sessionId, project }, { status: 201 });
  } catch (error) {
    console.error('Project create error:', error);
    return NextResponse.json({ error: toErrorMessage(error) }, { status: 500 });
  }
}

