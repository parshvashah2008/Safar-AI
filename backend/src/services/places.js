/**
 * Safar AI - Real-Time Geocoding & Places Service
 * Powered by OpenStreetMap Nominatim API (Free, open global geospatial data).
 */

export async function lookupPlace(query) {
  if (!query || typeof query !== 'string') {
    return null;
  }

  const clean = query.trim();
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(clean)}&limit=1`;
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Safar-AI-Travel-App/1.0 (contact: info@safar-ai.org)',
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
