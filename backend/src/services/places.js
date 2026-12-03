/**
 * Safar AI - Real-Time Geocoding & Places Service
 * Powered by Open-Meteo Geocoding + OpenStreetMap Nominatim API.
 */

export async function lookupPlace(query) {
  if (!query || typeof query !== 'string') {
    return null;
  }

  const clean = query.trim();

  // Primary: Open-Meteo Geocoding API (fast global city center resolution)
  try {
    const omUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(clean)}&count=1&language=en&format=json`;
    const omRes = await fetch(omUrl, { signal: AbortSignal.timeout(3000) });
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
          source: 'Open-Meteo Geocoder',
        };
      }
    }
  } catch {}

  // Secondary: OpenStreetMap Nominatim
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(clean)}&limit=1`;
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Safar-AI-Travel-App/2.0 (https://parshvashah2008.github.io/Safar-AI/)',
      },
      signal: AbortSignal.timeout(3500),
    });

    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        const item = data[0];
        return {
          name: clean,
          displayName: item.display_name,
          latitude: parseFloat(item.lat),
          longitude: parseFloat(item.lon),
          type: item.type,
          importance: item.importance,
          boundingBox: item.boundingbox,
          source: 'OpenStreetMap Nominatim',
        };
      }
    }
  } catch (err) {
    console.warn(`[PlacesService] Nominatim lookup failed for "${clean}":`, err.message);
  }

  return null;
}
