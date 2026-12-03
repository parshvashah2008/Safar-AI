/**
 * SAFAR AI — Zero-Trust Security Guard for API Routes
 * Provides sliding-window rate limiting, strict Zod validation, input sanitization,
 * prompt-injection defense, and structured request tracing.
 */

import { NextRequest, NextResponse } from 'next/server';
import type { ZodSchema } from 'zod';

interface RateBucket {
  count: number;
  resetAt: number;
}

const rateBuckets = new Map<string, RateBucket>();
const MAX_BUCKETS = 10000;

export function getClientIp(req: NextRequest): string {
  const xff = req.headers.get('x-forwarded-for');
  if (xff) return xff.split(',')[0].trim();
  const realIp = req.headers.get('x-real-ip');
  if (realIp) return realIp.trim();
  return '127.0.0.1';
}

export function checkRateLimit(
  bucketKey: string,
  limit: number = 60,
  windowMs: number = 60_000
): { allowed: boolean; remaining: number; resetAt: number } {
  const now = Date.now();

  if (rateBuckets.size > MAX_BUCKETS) {
    // Evict expired buckets first
    for (const [k, b] of rateBuckets.entries()) {
      if (now > b.resetAt) rateBuckets.delete(k);
    }
    if (rateBuckets.size > MAX_BUCKETS) rateBuckets.clear();
  }

  const current = rateBuckets.get(bucketKey);
  if (!current || now > current.resetAt) {
    const fresh: RateBucket = { count: 1, resetAt: now + windowMs };
    rateBuckets.set(bucketKey, fresh);
    return { allowed: true, remaining: limit - 1, resetAt: fresh.resetAt };
  }

  if (current.count >= limit) {
    return { allowed: false, remaining: 0, resetAt: current.resetAt };
  }

  current.count += 1;
  return { allowed: true, remaining: Math.max(0, limit - current.count), resetAt: current.resetAt };
}

export function sanitizeTextInput(input: string, maxLength: number = 300): string {
  return String(input || '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

/**
 * Mitigates common LLM prompt injection attempts while preserving normal user intent.
 */
export function sanitizePromptInput(input: string, maxLength: number = 1200): string {
  const cleaned = sanitizeTextInput(input, maxLength);
  return cleaned
    .replace(/ignore\s+(all\s+)?(previous|above)\s+instructions?/gi, '[filtered]')
    .replace(/system\s*:\s*/gi, '')
    .replace(/<\s*\/?\s*(system|assistant|prompt)\s*>/gi, '');
}

export function generateRequestId(): string {
  return `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function applySecurityHeaders(response: NextResponse, requestId: string, rate?: { remaining: number; limit: number; resetAt: number }): NextResponse {
  response.headers.set('X-Request-Id', requestId);
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (rate) {
    response.headers.set('X-RateLimit-Limit', String(rate.limit));
    response.headers.set('X-RateLimit-Remaining', String(rate.remaining));
    response.headers.set('X-RateLimit-Reset', String(Math.ceil(rate.resetAt / 1000)));
  }
  return response;
}

export async function validateJsonBody<T>(
  req: NextRequest,
  schema: ZodSchema<T>,
  rateConfig: { key: string; limit?: number; windowMs?: number } = { key: 'api', limit: 60, windowMs: 60_000 }
): Promise<{ ok: true; data: T; requestId: string; rate: { remaining: number; limit: number; resetAt: number } } | { ok: false; response: NextResponse }> {
  const requestId = generateRequestId();
  const limit = rateConfig.limit ?? 60;
  const ip = getClientIp(req);
  const rateCheck = checkRateLimit(`${rateConfig.key}:${ip}`, limit, rateConfig.windowMs ?? 60_000);
  const rateMeta = { remaining: rateCheck.remaining, limit, resetAt: rateCheck.resetAt };

  if (!rateCheck.allowed) {
    const res = NextResponse.json(
      { success: false, error: 'Too many requests. Please slow down and try again shortly.', requestId },
      { status: 429 }
    );
    res.headers.set('Retry-After', String(Math.max(1, Math.ceil((rateCheck.resetAt - Date.now()) / 1000))));
    return { ok: false, response: applySecurityHeaders(res, requestId, rateMeta) };
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    const res = NextResponse.json({ success: false, error: 'Invalid JSON request payload.', requestId }, { status: 400 });
    return { ok: false, response: applySecurityHeaders(res, requestId, rateMeta) };
  }

  const parsed = schema.safeParse(rawBody);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    const res = NextResponse.json(
      {
        success: false,
        error: firstIssue ? `${firstIssue.path.join('.') || 'input'}: ${firstIssue.message}` : 'Validation failed',
        requestId,
      },
      { status: 400 }
    );
    return { ok: false, response: applySecurityHeaders(res, requestId, rateMeta) };
  }

  return { ok: true, data: parsed.data, requestId, rate: rateMeta };
}
