/**
 * SAFAR AI — Real-Time Open Public Data Engines (Zero API Keys Required)
 * Connects live to Open-Meteo, OpenSky Network ADS-B, OSRM Routing,
 * OpenStreetMap Nominatim, Wikipedia REST/Geosearch, and MyMemory Translation.
 * Protected by bounded LRU+TTL caching and request coalescing for 10M+ user scale.
 */

import { globalApiCache } from '@/lib/cache/ttl-cache';
import { sanitizeTextInput } from '@/lib/security/guard';

export interface LiveGeoPlace {
  name: string;
  displayName: string;
  latitude: number;
  longitude: number;
  country?: string;
  source: string;
}

export interface LiveDriveRoute {
  distanceKm: number;
  durationMinutes: number;
  durationFormatted: string;
  isLive: boolean;
  source: string;
}

export interface LiveAirborneAircraft {
  icao24: string;
  callsign: string;
  originCountry: string;
  latitude: number | null;
  longitude: number | null;
  altitudeFt: number;
  speedKmh: number;
  headingDeg: number;
  onGround: boolean;
  verticalRateMs: number;
}

export interface LiveDestinationIntel {
  title: string;
  extract: string;
  thumbnail?: string;
  nearbyAttractions: Array<{ title: string; distMeters: number; lat: number; lng: number }>;
  countryFacts?: {
    officialName: string;
    capital?: string;
    currencies?: string[];
    languages?: string[];
    timezones?: string[];
  };
  isLive: boolean;
}

/**
 * 1. Live City-Center Geocoding via Open-Meteo Geocoding API + Nominatim Fallback (24h cached)
 */
export async function fetchLiveGeocode(query: string): Promise<LiveGeoPlace | null> {
  const clean = sanitizeTextInput(query, 120);
  if (!clean) return null;

  return globalApiCache.getOrLoad(`geo:${clean.toLowerCase()}`, 24 * 60 * 60 * 1000, async () => {
    // Primary: Open-Meteo Geocoding API (fast, reliable, CORS-safe, works identically in Browser & Node)
    try {
      const omUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(clean)}&count=1&language=en&format=json`;
      const omRes = await fetch(omUrl, { signal: AbortSignal.timeout(3500) });
      if (omRes.ok) {
        const omData = await omRes.json();
        const hit = omData?.results?.[0];
        if (hit && typeof hit.latitude === 'number' && typeof hit.longitude === 'number') {
          return {
            name: hit.name || clean,
            displayName: [hit.name, hit.admin1, hit.country].filter(Boolean).join(', '),
            latitude: hit.latitude,
            longitude: hit.longitude,
            country: hit.country,
            source: 'Open-Meteo Live Geocoder',
          };
        }
      }
    } catch {}

    // Fallback: OpenStreetMap Nominatim
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&q=${encodeURIComponent(clean)}&limit=1`;
      const headers: Record<string, string> = { Accept: 'application/json' };
      if (typeof window === 'undefined') {
        headers['User-Agent'] = 'Safar-AI-Platform/2.0 (https://parshvashah2008.github.io/Safar-AI/)';
      }
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(4500) });
      if (res.ok) {
        const rows = await res.json();
        if (Array.isArray(rows) && rows.length > 0) {
          const r = rows[0];
          return {
            name: clean,
            displayName: r.display_name,
            latitude: parseFloat(r.lat),
            longitude: parseFloat(r.lon),
            country: r.address?.country,
            source: 'OpenStreetMap Nominatim',
          };
        }
      }
    } catch {}

    return null;
  });
}

/**
 * 2. Live Highway Distance & Drive Duration via OSRM (12h cached)
 */
export async function fetchLiveDrivingRoute(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number }
): Promise<LiveDriveRoute | null> {
  const key = `osrm:${from.lat.toFixed(3)},${from.lng.toFixed(3)}->${to.lat.toFixed(3)},${to.lng.toFixed(3)}`;

  return globalApiCache.getOrLoad(key, 12 * 60 * 60 * 1000, async () => {
    try {
      const url = `https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=false`;
      const res = await fetch(url, { signal: AbortSignal.timeout(4500) });
      if (res.ok) {
        const data = await res.json();
        const route = data?.routes?.[0];
        if (route && typeof route.distance === 'number' && typeof route.duration === 'number') {
          const distanceKm = Math.max(1, Math.round(route.distance / 1000));
          const durationMinutes = Math.max(1, Math.round(route.duration / 60));
          const hrs = Math.floor(durationMinutes / 60);
          const mins = durationMinutes % 60;
          return {
            distanceKm,
            durationMinutes,
            durationFormatted: hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`,
            isLive: true,
            source: 'OSRM Live Highway Graph',
          };
        }
      }
    } catch {
      // Fallback handled by caller
    }
    return null;
  });
}

/**
 * 3. Live Airspace Aircraft Radar via OpenSky Network ADS-B (30s cached)
 */
export async function fetchLiveOpenSkyAirspace(
  centerLat: number = 19.0896,
  centerLng: number = 72.8656,
  carrierFilter?: string
): Promise<{
  aircraft: LiveAirborneAircraft[];
  matchedCallsign?: LiveAirborneAircraft;
  isLive: boolean;
  source: string;
  fetchedAt: string;
}> {
  const latBox = 4.5;
  const lngBox = 4.5;
  const lamin = (centerLat - latBox).toFixed(2);
  const lamax = (centerLat + latBox).toFixed(2);
  const lomin = (centerLng - lngBox).toFixed(2);
  const lomax = (centerLng + lngBox).toFixed(2);
  const cacheKey = `opensky:${lamin}:${lomin}:${lamax}:${lomax}`;

  const rawAircraft: LiveAirborneAircraft[] = await globalApiCache.getOrLoad(cacheKey, 30 * 1000, async () => {
    try {
      const url = `https://opensky-network.org/api/states/all?lamin=${lamin}&lomin=${lomin}&lamax=${lamax}&lomax=${lomax}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
      if (res.ok) {
        const data = await res.json();
        const states: any[][] = Array.isArray(data?.states) ? data.states : [];
        return states
          .filter((s) => s[1] && String(s[1]).trim().length >= 3)
          .slice(0, 40)
          .map((s) => ({
            icao24: String(s[0] || '').toUpperCase(),
            callsign: String(s[1] || '').trim(),
            originCountry: String(s[2] || 'Global'),
            longitude: typeof s[5] === 'number' ? s[5] : null,
            latitude: typeof s[6] === 'number' ? s[6] : null,
            altitudeFt: typeof s[7] === 'number' ? Math.max(0, Math.round(s[7] * 3.28084)) : 0,
            onGround: Boolean(s[8]),
            speedKmh: typeof s[9] === 'number' ? Math.max(0, Math.round(s[9] * 3.6)) : 0,
            headingDeg: typeof s[10] === 'number' ? Math.round(s[10]) : 0,
            verticalRateMs: typeof s[11] === 'number' ? s[11] : 0,
          }));
      }
    } catch {
      // OpenSky occasionally rate-limits anonymous bursts
    }
    return [] as LiveAirborneAircraft[];
  });

  const cleanFilter = (carrierFilter || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const ICAO_ALIAS: Record<string, string> = {
    '6E': 'IGO',
    AI: 'AIC',
    IX: 'AXB',
    QP: 'AKJ',
    SG: 'SEJ',
    UK: 'VTI',
    EK: 'UAE',
    LH: 'DLH',
    BA: 'BAW',
    LX: 'SWR',
    SQ: 'SIA',
    QR: 'QTR',
    EY: 'ETD',
  };

  let matched: LiveAirborneAircraft | undefined;
  if (cleanFilter && rawAircraft.length > 0) {
    const iataPrefix = cleanFilter.slice(0, 2);
    const icaoPrefix = ICAO_ALIAS[iataPrefix] || iataPrefix;
    matched =
      rawAircraft.find((a) => a.callsign.includes(cleanFilter)) ||
      rawAircraft.find((a) => a.callsign.startsWith(icaoPrefix) && !a.onGround) ||
      rawAircraft.find((a) => a.callsign.startsWith(icaoPrefix));
  }

  return {
    aircraft: rawAircraft,
    matchedCallsign: matched,
    isLive: rawAircraft.length > 0,
    source: rawAircraft.length > 0 ? 'OpenSky Network Live ADS-B Radar' : 'Schedule Telemetry Fallback',
    fetchedAt: new Date().toISOString(),
  };
}

/**
 * 4. Live Destination Knowledge via Wikipedia REST & Geosearch (6h cached)
 */
export async function fetchLiveDestinationIntel(
  destination: string,
  lat?: number,
  lng?: number
): Promise<LiveDestinationIntel | null> {
  const clean = sanitizeTextInput(destination, 80);
  if (!clean) return null;

  return globalApiCache.getOrLoad(`wiki:${clean.toLowerCase()}`, 6 * 60 * 60 * 1000, async () => {
    try {
      const slug = encodeURIComponent(clean.replace(/\s+/g, '_'));
      const summaryRes = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`, {
        signal: AbortSignal.timeout(4000),
      });

      let title = clean;
      let extract = '';
      let thumbnail: string | undefined;
      let resolvedLat = lat;
      let resolvedLng = lng;

      if (summaryRes.ok) {
        const sData = await summaryRes.json();
        title = sData.title || clean;
        extract = sData.extract || '';
        thumbnail = sData.thumbnail?.source;
        if (sData.coordinates) {
          resolvedLat = sData.coordinates.lat;
          resolvedLng = sData.coordinates.lon;
        }
      }

      let nearbyAttractions: Array<{ title: string; distMeters: number; lat: number; lng: number }> = [];
      if (typeof resolvedLat === 'number' && typeof resolvedLng === 'number') {
        try {
          const geoUrl = `https://en.wikipedia.org/w/api.php?action=query&list=geosearch&gscoord=${resolvedLat}|${resolvedLng}&gsradius=10000&gslimit=10&format=json&origin=*`;
          const geoRes = await fetch(geoUrl, { signal: AbortSignal.timeout(4000) });
          if (geoRes.ok) {
            const gData = await geoRes.json();
            const items = gData?.query?.geosearch || [];
            nearbyAttractions = items.map((item: any) => ({
              title: String(item.title),
              distMeters: Math.round(Number(item.dist) || 0),
              lat: Number(item.lat),
              lng: Number(item.lon),
            }));
          }
        } catch {}
      }

      if (!extract && nearbyAttractions.length === 0) return null;
      return {
        title,
        extract,
        thumbnail,
        nearbyAttractions,
        isLive: true,
      };
    } catch {
      return null;
    }
  });
}

/**
 * 5. Live Real-Time Translation via MyMemory Public API (12h cached)
 */
export async function fetchLivePublicTranslation(
  text: string,
  targetLang: string,
  sourceLang: string = 'en'
): Promise<{
  translatedText: string;
  provider: string;
  isLive: boolean;
} | null> {
  const cleanText = sanitizeTextInput(text, 500);
  if (!cleanText) return null;

  const src = sourceLang === 'Auto-detect' ? 'en' : sourceLang;
  const key = `tr:${src}:${targetLang}:${cleanText.toLowerCase()}`;

  return globalApiCache.getOrLoad(key, 12 * 60 * 60 * 1000, async () => {
    try {
      const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(cleanText)}&langpair=${encodeURIComponent(src)}|${encodeURIComponent(targetLang)}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(4500) });
      if (res.ok) {
        const data = await res.json();
        const translated = data?.responseData?.translatedText;
        if (translated && data?.responseStatus === 200) {
          return {
            translatedText: String(translated),
            provider: 'MyMemory Live Neural Translation',
            isLive: true,
          };
        }
      }
    } catch {}
    return null;
  });
}
