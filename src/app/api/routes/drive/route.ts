import { NextRequest, NextResponse } from 'next/server';
import { fetchLiveCorridorDrive } from '@/lib/services/api-client';
import { applySecurityHeaders, checkRateLimit, generateRequestId, getClientIp, sanitizeTextInput } from '@/lib/security/guard';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const requestId = generateRequestId();
  const limit = 100;
  const rc = checkRateLimit(`drive:${getClientIp(request)}`, limit, 60_000);
  const rateMeta = { limit, remaining: rc.remaining, resetAt: rc.resetAt };
  if (!rc.allowed) {
    return applySecurityHeaders(NextResponse.json({ success: false, error: 'Too many requests', requestId }, { status: 429 }), requestId, rateMeta);
  }

  try {
    const { searchParams } = new URL(request.url);
    const origin = sanitizeTextInput(searchParams.get('origin') || 'Akola', 100);
    const destination = sanitizeTextInput(searchParams.get('destination') || 'Nagpur', 100);
    const route = await fetchLiveCorridorDrive(origin, destination);
    return applySecurityHeaders(
      NextResponse.json({ success: Boolean(route), origin, destination, route, requestId }),
      requestId,
      rateMeta
    );
  } catch {
    return applySecurityHeaders(
      NextResponse.json({ success: false, error: 'Failed to compute driving corridor', requestId }, { status: 500 }),
      requestId,
      rateMeta
    );
  }
}
