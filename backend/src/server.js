/**
 * Safar AI - Real-Time Travel API Backend (10M+ Scale Production Microservice)
 * Features Helmet security headers, gzip compression, sliding-window rate limiting,
 * Zod input validation, bounded LRU+TTL caching, and OpenSky/OSRM/Open-Meteo live feeds.
 */

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import dotenv from 'dotenv';
import { z } from 'zod';
import { resolveTransitProfile } from './services/airports.js';
import { searchFlights } from './services/flights.js';
import { searchTrains } from './services/trains.js';
import { getLiveWeather } from './services/weather.js';
import { getLiveExchangeRates } from './services/currency.js';
import { trackFlightStatus } from './services/flight-tracker.js';
import { lookupPlace } from './services/places.js';
import { backendCache } from './utils/cache.js';
import {
  requestContextMiddleware,
  createRateLimiter,
  sanitizeStr,
  errorHandlerMiddleware,
} from './middleware/security.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 4000;
const metrics = {
  totalRequests: 0,
  startTime: Date.now(),
};

// Core Security & Performance Middleware
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(compression());
app.use(cors({ origin: '*', methods: ['GET', 'POST', 'OPTIONS'] }));
app.use(express.json({ limit: '64kb' }));
app.use(requestContextMiddleware);
app.use(createRateLimiter({ windowMs: 60_000, maxRequests: 180, bucketPrefix: 'safar-api' }));

// Structured Request Telemetry Logger
app.use((req, res, next) => {
  const start = Date.now();
  metrics.totalRequests += 1;
  res.on('finish', () => {
    const duration = Date.now() - start;
    console.log(`[HTTP][${req.requestId}] ${req.method} ${req.originalUrl} -> ${res.statusCode} (${duration}ms)`);
  });
  next();
});

// Validation Schemas
const flightSearchSchema = z.object({
  origin: z.string().min(1).max(120).default('Mumbai'),
  destination: z.string().min(1).max(120).default('Mangalore'),
  departureDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  returnDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  passengers: z.coerce.number().int().min(1).max(9).default(1),
  cabinClass: z.enum(['economy', 'premium_economy', 'business', 'first']).default('economy'),
  currency: z.string().min(3).max(5).default('INR'),
});

const trainSearchSchema = z.object({
  origin: z.string().min(1).max(120).default('Akola'),
  destination: z.string().min(1).max(120).default('Mangalore'),
  travelDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  passengers: z.coerce.number().int().min(1).max(9).default(1),
  currency: z.string().min(3).max(5).default('INR'),
});

// Root Catalog & Status
app.get('/', (_req, res) => {
  res.json({
    name: 'Safar AI Real-Time API Engine',
    version: '2.0.0',
    status: 'ONLINE',
    architecture: 'Rate-limited, Zod-validated, LRU-cached, OpenSky/OSRM/Open-Meteo real-time telemetry',
    uptimeSeconds: Math.round(process.uptime()),
    endpoints: {
      health: 'GET /api/health',
      ready: 'GET /api/ready',
      flights: 'GET /api/flights/search?origin=...&destination=...',
      flightTracker: 'GET /api/flights/tracker?flightNumber=6E-5382',
      trains: 'GET /api/trains/search?origin=...&destination=...',
      driveRoute: 'GET /api/routes/drive?origin=Akola&destination=Nagpur',
      weather: 'GET /api/weather/live?city=...',
      currency: 'GET /api/currency/rates',
      transitProfile: 'GET /api/transit/profile?city=Akola',
      places: 'GET /api/places/search?q=Palitana',
      translate: 'POST /api/translate',
    },
  });
});

// 1. Health & Readiness Probes (Kubernetes / Load Balancer ready)
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'healthy',
    service: 'safar-backend',
    version: '2.0.0',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    totalRequestsServed: metrics.totalRequests,
    cache: backendCache.stats(),
  });
});

app.get('/api/ready', (_req, res) => {
  res.json({ ready: true, timestamp: new Date().toISOString() });
});

// 2. Real-Time Flight Search (GET & POST)
app.get('/api/flights/search', async (req, res, next) => {
  try {
    const parsed = flightSearchSchema.safeParse({
      origin: sanitizeStr(req.query.origin || 'Mumbai'),
      destination: sanitizeStr(req.query.destination || 'Mangalore'),
      departureDate: req.query.departureDate ? sanitizeStr(req.query.departureDate, 10) : undefined,
      returnDate: req.query.returnDate ? sanitizeStr(req.query.returnDate, 10) : undefined,
      passengers: req.query.passengers,
      cabinClass: req.query.cabinClass,
      currency: sanitizeStr(req.query.currency || 'INR', 5),
    });
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: parsed.error.issues[0]?.message || 'Invalid search query' });
    }
    const result = await searchFlights(parsed.data);
    res.setHeader('Cache-Control', 'public, max-age=120');
    res.json(result);
  } catch (error) {
    next(error);
  }
});

app.post('/api/flights/search', async (req, res, next) => {
  try {
    const parsed = flightSearchSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: parsed.error.issues[0]?.message || 'Invalid search body' });
    }
    const result = await searchFlights(parsed.data);
    res.json(result);
  } catch (error) {
    next(error);
  }
});

// 3. Live Flight Status & OpenSky ADS-B Radar Tracker
app.get('/api/flights/tracker', async (req, res, next) => {
  try {
    const flightNumber = sanitizeStr(req.query.flightNumber || req.query.fn || '6E-5382', 20);
    const lat = Number(req.query.lat) || 19.0896;
    const lng = Number(req.query.lng) || 72.8656;
    const statusData = await trackFlightStatus(flightNumber, lat, lng);
    res.setHeader('Cache-Control', 'public, max-age=20');
    res.json(statusData);
  } catch (error) {
    next(error);
  }
});

// 4. Real-Time Trains Search
app.get('/api/trains/search', async (req, res, next) => {
  try {
    const parsed = trainSearchSchema.safeParse({
      origin: sanitizeStr(req.query.origin || 'Akola'),
      destination: sanitizeStr(req.query.destination || 'Mangalore'),
      travelDate: req.query.travelDate ? sanitizeStr(req.query.travelDate, 10) : undefined,
      passengers: req.query.passengers,
      currency: sanitizeStr(req.query.currency || 'INR', 5),
    });
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: parsed.error.issues[0]?.message || 'Invalid train query' });
    }
    const result = await searchTrains(parsed.data);
    res.json(result);
  } catch (error) {
    next(error);
  }
});

app.post('/api/trains/search', async (req, res, next) => {
  try {
    const parsed = trainSearchSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: parsed.error.issues[0]?.message || 'Invalid train body' });
    }
    const result = await searchTrains(parsed.data);
    res.json(result);
  } catch (error) {
    next(error);
  }
});

// 5. Real-Time Highway Drive Route (OSRM + Nominatim, 12h Cached)
app.get('/api/routes/drive', async (req, res, next) => {
  try {
    const origin = sanitizeStr(req.query.origin || 'Akola');
    const destination = sanitizeStr(req.query.destination || 'Nagpur');
    const cacheKey = `osrm:${origin.toLowerCase()}->${destination.toLowerCase()}`;

    const { data, cacheHit } = await backendCache.getOrLoad(cacheKey, 12 * 60 * 60 * 1000, async () => {
      const [oPlace, dPlace] = await Promise.all([lookupPlace(origin), lookupPlace(destination)]);
      const oProf = resolveTransitProfile(origin);
      const dProf = resolveTransitProfile(destination);
      const oLat = oPlace?.latitude ?? oProf.airport.lat;
      const oLng = oPlace?.longitude ?? oProf.airport.lng;
      const dLat = dPlace?.latitude ?? dProf.airport.lat;
      const dLng = dPlace?.longitude ?? dProf.airport.lng;

      try {
        const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${oLng},${oLat};${dLng},${dLat}?overview=false`;
        const r = await fetch(osrmUrl, { signal: AbortSignal.timeout(4500) });
        if (r.ok) {
          const j = await r.json();
          const rt = j?.routes?.[0];
          if (rt) {
            const km = Math.max(1, Math.round(rt.distance / 1000));
            const mins = Math.max(1, Math.round(rt.duration / 60));
            return {
              success: true,
              origin,
              destination,
              distanceKm: km,
              durationMinutes: mins,
              durationFormatted: `${Math.floor(mins / 60)}h ${mins % 60}m`,
              source: 'OSRM Live Highway Routing',
            };
          }
        }
      } catch {}
      return { success: false, origin, destination, error: 'Route geometry temporarily unavailable' };
    });

    res.setHeader('X-Cache', cacheHit ? 'HIT' : 'MISS');
    res.json(data);
  } catch (error) {
    next(error);
  }
});

// 6. Real-Time Live Weather (via Open-Meteo, 10m Cached)
app.get('/api/weather/live', async (req, res, next) => {
  try {
    const city = sanitizeStr(req.query.city || 'Mumbai');
    let latitude = req.query.lat ? Number(req.query.lat) : NaN;
    let longitude = req.query.lng ? Number(req.query.lng) : NaN;

    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      const place = await lookupPlace(city);
      if (place) {
        latitude = place.latitude;
        longitude = place.longitude;
      } else {
        const prof = resolveTransitProfile(city);
        latitude = prof.airport.lat;
        longitude = prof.airport.lng;
      }
    }

    const key = `weather:${latitude.toFixed(2)},${longitude.toFixed(2)}`;
    const { data, cacheHit } = await backendCache.getOrLoad(key, 10 * 60 * 1000, () =>
      getLiveWeather(latitude, longitude, city)
    );
    res.setHeader('X-Cache', cacheHit ? 'HIT' : 'MISS');
    res.json(data);
  } catch (error) {
    next(error);
  }
});

// 7. Real-Time Live Currency Exchange Rates (1h Cached)
app.get('/api/currency/rates', async (_req, res, next) => {
  try {
    const { data, cacheHit } = await backendCache.getOrLoad('currency:usd', 60 * 60 * 1000, () =>
      getLiveExchangeRates()
    );
    res.setHeader('X-Cache', cacheHit ? 'HIT' : 'MISS');
    res.json(data);
  } catch (error) {
    next(error);
  }
});

// 8. Transit & Station Resolver Profile
app.get('/api/transit/profile', (req, res, next) => {
  try {
    const city = sanitizeStr(req.query.city || req.query.q || 'Akola');
    const profile = resolveTransitProfile(city);
    res.json({ success: true, profile });
  } catch (error) {
    next(error);
  }
});

// 9. Live Places Search (OpenStreetMap Nominatim, 24h Cached)
app.get('/api/places/search', async (req, res, next) => {
  try {
    const query = sanitizeStr(req.query.q || req.query.query || 'Palitana');
    const { data, cacheHit } = await backendCache.getOrLoad(`place:${query.toLowerCase()}`, 24 * 60 * 60 * 1000, () =>
      lookupPlace(query)
    );
    res.setHeader('X-Cache', cacheHit ? 'HIT' : 'MISS');
    res.json({ success: true, place: data });
  } catch (error) {
    next(error);
  }
});

// 10. Real-Time Translation Proxy (MyMemory Live API)
app.post('/api/translate', async (req, res, next) => {
  try {
    const text = sanitizeStr(req.body?.text, 500);
    const sourceLang = sanitizeStr(req.body?.sourceLang || 'en', 10);
    const targetLang = sanitizeStr(req.body?.targetLang || 'hi', 10);
    if (!text) return res.status(400).json({ success: false, error: 'Text is required' });

    const { data } = await backendCache.getOrLoad(`tr:${sourceLang}:${targetLang}:${text}`, 12 * 60 * 60 * 1000, async () => {
      const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(sourceLang)}|${encodeURIComponent(targetLang)}`;
      const r = await fetch(url, { signal: AbortSignal.timeout(4500) });
      if (r.ok) {
        const j = await r.json();
        if (j?.responseData?.translatedText) {
          return {
            success: true,
            translatedText: j.responseData.translatedText,
            provider: 'MyMemory Live Neural Translation',
          };
        }
      }
      return { success: false, error: 'Translation unavailable' };
    });

    res.json(data);
  } catch (error) {
    next(error);
  }
});

app.use(errorHandlerMiddleware);

app.listen(PORT, () => {
  console.log(`🚀 [Safar-AI-Backend v2] Secure Live API server listening on http://localhost:${PORT}`);
});
