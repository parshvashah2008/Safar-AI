import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { searchRealTimeFlights } from '@/lib/services/live-pricing-service';
import { fetchLiveExchangeRates } from '@/lib/services/currency-service';
import {
  applySecurityHeaders,
  checkRateLimit,
  generateRequestId,
  getClientIp,
  sanitizeTextInput,
  validateJsonBody,
} from '@/lib/security/guard';

export const dynamic = 'force-dynamic';

const flightSearchSchema = z.object({
  origin: z.string().min(1).max(120).default('DEL'),
  destination: z.string().min(1).max(120).default('JFK'),
  departureDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  returnDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  passengers: z.coerce.number().int().min(1).max(9).default(1),
  cabinClass: z.enum(['economy', 'premium_economy', 'business', 'first']).default('economy'),
  currency: z.string().min(3).max(5).default('INR'),
});

export async function GET(request: NextRequest) {
  const requestId = generateRequestId();
  const limit = 120;
  const rc = checkRateLimit(`flights:${getClientIp(request)}`, limit, 60_000);
  const rateMeta = { limit, remaining: rc.remaining, resetAt: rc.resetAt };

  if (!rc.allowed) {
    return applySecurityHeaders(
      NextResponse.json({ success: false, error: 'Too many requests', requestId }, { status: 429 }),
      requestId,
      rateMeta
    );
  }

  try {
    const { searchParams } = new URL(request.url);
    const parsed = flightSearchSchema.safeParse({
      origin: sanitizeTextInput(searchParams.get('origin') || 'DEL', 120),
      destination: sanitizeTextInput(searchParams.get('destination') || 'JFK', 120),
      departureDate: searchParams.get('departureDate') || undefined,
      returnDate: searchParams.get('returnDate') || undefined,
      passengers: searchParams.get('passengers') || 1,
      cabinClass: searchParams.get('cabinClass') || 'economy',
      currency: sanitizeTextInput(searchParams.get('currency') || 'INR', 5),
    });

    if (!parsed.success) {
      return applySecurityHeaders(
        NextResponse.json({ success: false, error: parsed.error.issues[0]?.message || 'Invalid search parameters', requestId }, { status: 400 }),
        requestId,
        rateMeta
      );
    }

    const q = parsed.data;
    const departureDate = q.departureDate || new Date().toISOString().split('T')[0];
    const ratesData = await fetchLiveExchangeRates().catch(() => ({ rates: { USD: 1, INR: 86.45 }, lastUpdated: '', isLive: false }));

    const flights = searchRealTimeFlights({
      origin: q.origin || 'DEL',
      destination: q.destination || 'JFK',
      departureDate,
      returnDate: q.returnDate,
      passengers: q.passengers || 1,
      cabinClass: q.cabinClass || 'economy',
      currency: q.currency || 'INR',
      liveRates: ratesData.rates,
    });

    return applySecurityHeaders(
      NextResponse.json({
        success: true,
        query: { ...q, departureDate },
        exchangeRateTimestamp: ratesData.lastUpdated,
        resultsCount: flights.length,
        offers: flights,
        requestId,
      }),
      requestId,
      rateMeta
    );
  } catch {
    return applySecurityHeaders(
      NextResponse.json({ success: false, error: 'Failed to search real-time flight offers', requestId }, { status: 500 }),
      requestId,
      rateMeta
    );
  }
}

export async function POST(request: NextRequest) {
  const validated = await validateJsonBody(request, flightSearchSchema, { key: 'flights-post', limit: 90, windowMs: 60_000 });
  if (!validated.ok) return validated.response;

  const { data: q, requestId, rate } = validated;
  try {
    const departureDate = q.departureDate || new Date().toISOString().split('T')[0];
    const ratesData = await fetchLiveExchangeRates().catch(() => ({ rates: { USD: 1, INR: 86.45 }, lastUpdated: '', isLive: false }));

    const flights = searchRealTimeFlights({
      origin: q.origin || 'DEL',
      destination: q.destination || 'JFK',
      departureDate,
      returnDate: q.returnDate,
      passengers: q.passengers || 1,
      cabinClass: q.cabinClass || 'economy',
      currency: q.currency || 'INR',
      liveRates: ratesData.rates,
    });

    return applySecurityHeaders(
      NextResponse.json({
        success: true,
        offers: flights,
        resultsCount: flights.length,
        timestamp: new Date().toISOString(),
        requestId,
      }),
      requestId,
      rate
    );
  } catch {
    return applySecurityHeaders(
      NextResponse.json({ success: false, error: 'Failed to process flight search request', requestId }, { status: 500 }),
      requestId,
      rate
    );
  }
}
