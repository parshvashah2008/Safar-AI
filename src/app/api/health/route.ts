import { NextResponse } from 'next/server';
import { getAppConfig } from '@/lib/config';
import { globalApiCache } from '@/lib/cache/ttl-cache';

export async function GET() {
  const config = getAppConfig();

  return NextResponse.json({
    status: 'healthy',
    product: 'SAFAR AI',
    version: '2.0.0',
    timestamp: new Date().toISOString(),
    security: {
      hardcodedClientKeys: false,
      rateLimiting: 'sliding_window_per_ip',
      inputValidation: 'zod_strict_schemas',
      authEncryption: config.supabaseConfigured ? 'supabase_jwt_rls' : 'pbkdf2_sha256_salted_vault',
      headers: ['CSP', 'HSTS', 'X-Frame-Options', 'X-Content-Type-Options', 'Referrer-Policy'],
    },
    realtimePipelines: {
      weather: 'Open-Meteo Live Meteorological API',
      flightRadar: 'OpenSky Network Live ADS-B + Sector Radar',
      routing: 'OSRM Open Highway Geometry + OSM Nominatim',
      currency: 'Open Exchange Rates + Frankfurter (1h TTL)',
      translation: 'MyMemory Live Neural Translation',
      encyclopedia: 'Wikipedia REST + Geosearch Live Intel',
    },
    cache: {
      strategy: 'Bounded LRU + TTL + Stampede Coalescing',
      activeEntries: globalApiCache.size(),
    },
    services: {
      gemini: config.geminiConfigured ? 'connected' : 'byok_or_public_live_fallback',
      googleMaps: config.mapsConfigured ? 'connected' : 'osm_nominatim_osrm_live',
      supabase: config.supabaseConfigured ? 'postgres_rls_connected' : 'persistent_local_vault',
      translation: config.translateConfigured ? 'google_cloud_v2' : 'mymemory_live_translation',
      wallet: config.walletProviderConfigured ? 'live_provider' : 'atomic_idempotent_vault',
      flights: config.flightProviderConfigured ? 'live_provider' : 'corridor_engine_plus_opensky_radar',
    },
    demoMode: config.demoMode,
  });
}
