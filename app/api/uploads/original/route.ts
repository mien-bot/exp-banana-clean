import { NextRequest, NextResponse } from 'next/server';
import {
  extractRequestIdentity,
  enforceRateLimit,
  validateImagePayloadSize,
  parsePositiveIntegerEnv,
} from '@/lib/request-guards';
import { createProject, isDatabaseConfigured } from '@/lib/db';
import {
  uploadOriginalImage,
  isStorageConfigured,
  type UploadedBlob,
} from '@/lib/storage';
import { consumeDailyUsage, type UsageDecision } from '@/lib/usage-meter';

const UPLOAD_RATE_LIMIT_PER_MINUTE = parsePositiveIntegerEnv(
  'UPLOAD_RATE_LIMIT_PER_MINUTE',
  20,
  1,
  120
);

const MAX_UPLOAD_SIZE_BYTES = parsePositiveIntegerEnv(
  'MAX_UPLOAD_SIZE_BYTES',
  10 * 1024 * 1024,
  256 * 1024,
  50 * 1024 * 1024
);

const UPLOAD_DAILY_CAP_GLOBAL = parsePositiveIntegerEnv(
  'UPLOAD_DAILY_CAP_GLOBAL',
  5000,
  0,
  500000
);

const UPLOAD_DAILY_CAP_PER_IDENTITY = parsePositiveIntegerEnv(
  'UPLOAD_DAILY_CAP_PER_IDENTITY',
  100,
  0,
  50000
);

function usageCapError(usage: UsageDecision) {
  const retryAfterSeconds = Math.max(Math.ceil((usage.resetAt - Date.now()) / 1000), 1);
  return NextResponse.json(
    {
      error:
        usage.reason === 'global_daily_cap'
          ? 'Daily upload budget reached. Please retry after reset.'
          : 'Daily upload limit reached for this session. Please retry after reset.',
      reason: usage.reason,
      retryAfterSeconds,
      dayKey: usage.dayKey,
      resetAt: new Date(usage.resetAt).toISOString(),
    },
    {
      status: 429,
      headers: {
        'Retry-After': String(retryAfterSeconds),
      },
    }
  );
}

export async function POST(request: NextRequest) {
  // Check if storage is configured
  if (!isStorageConfigured()) {
    return NextResponse.json(
      { error: 'Storage not configured. Please contact the administrator.' },
      { status: 503 }
    );
  }

  // Extract identity for rate limiting and usage tracking
  const identity = extractRequestIdentity(request);
  if (!identity) {
    return NextResponse.json(
      { error: 'Unable to identify request source.' },
      { status: 400 }
    );
  }

  // Rate limit check
  const rateLimit = await enforceRateLimit(
    request,
    'upload',
    { windowMs: 60 * 1000, max: UPLOAD_RATE_LIMIT_PER_MINUTE }
  );
  if (!rateLimit.ok) {
    return NextResponse.json(
      { error: 'Too many upload requests. Please slow down.', retryAfterSeconds: rateLimit.result.retryAfterSeconds },
      { status: 429, headers: { 'Retry-After': String(rateLimit.result.retryAfterSeconds) } }
    );
  }

  // Check usage caps
  const usage = await consumeDailyUsage({
    scope: 'upload',
    identity,
    globalDailyMax: UPLOAD_DAILY_CAP_GLOBAL,
    identityDailyMax: UPLOAD_DAILY_CAP_PER_IDENTITY,
  });
  if (!usage.allowed) {
    return usageCapError(usage);
  }

  try {
    // Parse the multipart form data
    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const projectId = formData.get('projectId') as string | null;

    if (!file) {
      return NextResponse.json(
        { error: 'No file provided. Please upload an image.' },
        { status: 400 }
      );
    }

    // Validate file type
    if (!file.type.startsWith('image/')) {
      return NextResponse.json(
        { error: 'Invalid file type. Please upload an image file.' },
        { status: 400 }
      );
    }

    // Validate file size - convert file to base64 to use the validation function
    // Since we already have the file, we'll check size directly
    if (file.size > MAX_UPLOAD_SIZE_BYTES) {
      return NextResponse.json(
        { error: `File too large. Maximum size is ${MAX_UPLOAD_SIZE_BYTES} bytes.` },
        { status: 413 }
      );
    }

    // Convert file to buffer
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // Create or get project
    let actualProjectId = projectId;
    if (!actualProjectId) {
      // Create a new project for this upload
      const sessionId = identity.split('|')[1] || 'anonymous';
      const projectTitle = `Project ${new Date().toISOString().slice(0, 10)}`;
      
      if (isDatabaseConfigured()) {
        const project = await createProject({
          sessionId,
          title: projectTitle,
        });
        actualProjectId = project.id;
      } else {
        // Generate a temporary project ID when DB is not configured
        actualProjectId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
      }
    }

    // Upload to storage
    const uploadResult: UploadedBlob = await uploadOriginalImage({
      projectId: actualProjectId,
      fileName: file.name,
      contentType: file.type,
      buffer,
    });

    return NextResponse.json({
      success: true,
      assetId: uploadResult.pathname,
      url: uploadResult.url,
      contentType: uploadResult.contentType,
      sizeBytes: uploadResult.sizeBytes,
      projectId: actualProjectId,
    });
  } catch (error) {
    console.error('Upload error:', error);
    return NextResponse.json(
      { error: 'Failed to upload image. Please try again.' },
      { status: 500 }
    );
  }
}

export async function GET() {
  return NextResponse.json({
    message: 'Upload endpoint. Use POST to upload an image.',
    acceptedTypes: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
    maxSize: MAX_UPLOAD_SIZE_BYTES,
  });
}
