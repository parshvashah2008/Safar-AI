/**
 * Safar AI Backend — Enterprise Security Middleware
 * Rate limiting (sliding window), request IDs, input sanitization, safe errors.
 */

import crypto from 'crypto';

const buckets = new Map();
const MAX_BUCKETS = 15000;

export function requestContextMiddleware(req, res, next) {
  const requestId = req.headers['x-request-id'] || `sfr_${crypto.randomBytes(6).toString('hex')}`;
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
}

export function createRateLimiter({ windowMs = 60_000, maxRequests = 120, bucketPrefix = 'global' } = {}) {
  return (req, res, next) => {
    const now = Date.now();
    if (buckets.size > MAX_BUCKETS) {
      for (const [k, b] of buckets.entries()) {
        if (now > b.resetAt) buckets.delete(k);
      }
      if (buckets.size > MAX_BUCKETS) buckets.clear();
    }

    const ip =
      (typeof req.headers['x-forwarded-for'] === 'string' && req.headers['x-forwarded-for'].split(',')[0].trim()) ||
      req.ip ||
      '127.0.0.1';

    const key = `${bucketPrefix}:${ip}`;
    const entry = buckets.get(key);

    if (!entry || now > entry.resetAt) {
      const fresh = { count: 1, resetAt: now + windowMs };
      buckets.set(key, fresh);
      res.setHeader('X-RateLimit-Limit', String(maxRequests));
      res.setHeader('X-RateLimit-Remaining', String(maxRequests - 1));
      return next();
    }

    if (entry.count >= maxRequests) {
      const retrySec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retrySec));
      res.setHeader('X-RateLimit-Limit', String(maxRequests));
      res.setHeader('X-RateLimit-Remaining', '0');
      return res.status(429).json({
        success: false,
        error: 'Rate limit exceeded. Please retry shortly.',
        retryAfterSeconds: retrySec,
        requestId: req.requestId,
      });
    }

    entry.count += 1;
    res.setHeader('X-RateLimit-Limit', String(maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, maxRequests - entry.count)));
    return next();
  };
}

export function sanitizeStr(value, maxLen = 150) {
  return String(value || '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function errorHandlerMiddleware(err, req, res, _next) {
  const status = err.statusCode && Number.isInteger(err.statusCode) ? err.statusCode : 500;
  const isProd = process.env.NODE_ENV === 'production';
  console.error(`[Error][${req.requestId || 'unknown'}]`, err?.message || err);
  res.status(status).json({
    success: false,
    error: isProd && status >= 500 ? 'Internal server error' : err?.message || 'Unexpected error',
    requestId: req.requestId,
  });
}
