import { NextResponse } from 'next/server';
import { parsePositiveIntegerEnv } from '@/lib/request-guards';
import { getDailyUsageSnapshot } from '@/lib/usage-meter';
import {
  getUsageTotals,
  isDatabaseConfigured,
  listRecentUsageFailures,
} from '@/lib/db';

const ANALYZE_DAILY_CAP_GLOBAL = parsePositiveIntegerEnv(
  'ANALYZE_DAILY_CAP_GLOBAL',
  1000,
  0,
  500000
);
const ANALYZE_DAILY_CAP_PER_IDENTITY = parsePositiveIntegerEnv(
  'ANALYZE_DAILY_CAP_PER_IDENTITY',
  150,
  0,
  50000
);
const GENERATE_DAILY_CAP_GLOBAL = parsePositiveIntegerEnv(
  'GENERATE_DAILY_CAP_GLOBAL',
  400,
  0,
  500000
);
const GENERATE_DAILY_CAP_PER_IDENTITY = parsePositiveIntegerEnv(
  'GENERATE_DAILY_CAP_PER_IDENTITY',
  80,
  0,
  50000
);

function isAuthorized(request: Request): boolean {
  const configuredToken = process.env.USAGE_API_TOKEN?.trim();
  if (!configuredToken) {
    return true;
  }

  const headerToken = request.headers.get('x-usage-token')?.trim();
  const queryToken = new URL(request.url).searchParams.get('token')?.trim();
  const provided = headerToken || queryToken;
  return provided === configuredToken;
}

function parseScopes(request: Request): string[] | undefined {
  const url = new URL(request.url);
  const scopeParams = url.searchParams.getAll('scope');
  const scopeCsv = url.searchParams.get('scopes');

  const combined = [...scopeParams];
  if (scopeCsv) {
    combined.push(...scopeCsv.split(','));
  }

  const scopes = combined
    .map((value) => value.trim())
    .filter((value, index, all) => value.length > 0 && all.indexOf(value) === index);

  return scopes.length > 0 ? scopes : undefined;
}

export async function GET(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json(
      { error: 'Unauthorized usage API request.' },
      { status: 401 }
    );
  }

  const scopes = parseScopes(request);
  const snapshot = await getDailyUsageSnapshot(scopes);
  let durableTotals: Awaited<ReturnType<typeof getUsageTotals>> = [];
  let recentFailures: Awaited<ReturnType<typeof listRecentUsageFailures>> = [];
  let ledgerEnabled = false;

  if (isDatabaseConfigured()) {
    ledgerEnabled = true;
    try {
      const [totals, failures] = await Promise.all([
        getUsageTotals({ dayKey: snapshot.dayKey, scopes }),
        listRecentUsageFailures({ dayKey: snapshot.dayKey, scopes, limit: 20 }),
      ]);
      durableTotals = totals;
      recentFailures = failures;
    } catch (error) {
      console.error('Usage ledger query failed:', error);
    }
  }

  return NextResponse.json({
    snapshot,
    ledger: {
      enabled: ledgerEnabled,
      dayKey: snapshot.dayKey,
      totals: durableTotals,
      recentFailures,
    },
    caps: {
      analyze: {
        globalDailyMax: ANALYZE_DAILY_CAP_GLOBAL,
        identityDailyMax: ANALYZE_DAILY_CAP_PER_IDENTITY,
      },
      generate: {
        globalDailyMax: GENERATE_DAILY_CAP_GLOBAL,
        identityDailyMax: GENERATE_DAILY_CAP_PER_IDENTITY,
      },
    },
  });
}
