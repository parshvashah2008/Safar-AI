/**
 * SAFAR AI — Secure Client AI Engine (Zero Hardcoded Secrets)
 * Uses:
 *   1. User-configured API keys stored strictly in their local browser vault (BYOK), OR
 *   2. Real-time Server / Backend API proxy (when backend is configured), OR
 *   3. Grounded Real-Time Public Knowledge Engines (Wikipedia, Open-Meteo, MyMemory, Nominatim).
 */

import { getEncyclopedicDossierFallback } from '@/lib/services/encyclopedic-dossier';
import { sanitizePromptInput } from '@/lib/security/guard';
import {
  fetchLiveDestinationIntel,
  fetchLiveGeocode,
  fetchLivePublicTranslation,
} from '@/lib/services/realtime-public-apis';

export function getActiveGeminiKey(): string {
  if (typeof window !== 'undefined') {
    const saved = localStorage.getItem('safar_gemini_api_key')?.trim();
    if (saved && saved.length > 10) return saved;
  }
  return '';
}

export function getActiveGroqKey(): string {
  if (typeof window !== 'undefined') {
    const saved = localStorage.getItem('safar_groq_api_key')?.trim();
    if (saved && saved.length > 10) return saved;
  }
  return '';
}

export function hasClientAiCredentials(): boolean {
  return Boolean(getActiveGeminiKey() || getActiveGroqKey());
}

/**
 * Call Google Gemini 2.5 Flash using user-supplied browser vault key
 */
export async function callGemini(
  prompt: string,
  systemInstruction?: string,
  jsonMode: boolean = false
): Promise<string> {
  const apiKey = getActiveGeminiKey();
  if (!apiKey) throw new Error('No Gemini API key configured in browser vault.');

  const body: Record<string, unknown> = {
    contents: [{ parts: [{ text: sanitizePromptInput(prompt, 4000) }] }],
    generationConfig: {
      temperature: 0.3,
      ...(jsonMode ? { responseMimeType: 'application/json' } : {}),
    },
  };

  if (systemInstruction) {
    body.systemInstruction = {
      parts: [{ text: systemInstruction }],
    };
  }

  const models = ['gemini-2.5-flash', 'gemini-2.0-flash'];
  let lastErr = '';

  for (const model of models) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15000),
      });

      if (res.ok) {
        const data = await res.json();
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) return text;
      } else {
        lastErr = `HTTP ${res.status}`;
      }
    } catch (e: unknown) {
      lastErr = e instanceof Error ? e.message : String(e);
    }
  }

  throw new Error(`Gemini request failed (${lastErr})`);
}

/**
 * Call Groq (ultra-fast inference) using user-supplied browser vault key
 */
export async function callGroq(
  prompt: string,
  systemInstruction?: string,
  jsonMode: boolean = false
): Promise<string> {
  const apiKey = getActiveGroqKey();
  if (!apiKey) throw new Error('No Groq API key configured in browser vault.');

  const messages: Array<{ role: string; content: string }> = [];
  if (systemInstruction) {
    messages.push({ role: 'system', content: systemInstruction });
  }
  messages.push({ role: 'user', content: sanitizePromptInput(prompt, 4000) });

  const models = ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'];
  let lastErr = '';

  for (const model of models) {
    try {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          messages,
          temperature: 0.3,
          ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
        }),
        signal: AbortSignal.timeout(15000),
      });

      if (res.ok) {
        const data = await res.json();
        const content = data.choices?.[0]?.message?.content;
        if (content) return content;
      } else {
        lastErr = `HTTP ${res.status}`;
      }
    } catch (e: unknown) {
      lastErr = e instanceof Error ? e.message : String(e);
    }
  }

  throw new Error(`Groq request failed (${lastErr})`);
}

let geminiQuotaExhausted = typeof window !== 'undefined' && sessionStorage.getItem('safar_gemini_429') === 'true';

/**
 * Resilient Multi-Model Cascade using user BYOK credentials
 */
export async function callAiWithCascade(
  prompt: string,
  systemInstruction?: string,
  jsonMode: boolean = false
): Promise<string> {
  if (geminiQuotaExhausted && getActiveGroqKey()) {
    try {
      return await callGroq(prompt, systemInstruction, jsonMode);
    } catch (groqErr) {
      if (getActiveGeminiKey()) {
        return await callGemini(prompt, systemInstruction, jsonMode);
      }
      throw groqErr;
    }
  }

  if (getActiveGeminiKey()) {
    try {
      return await callGemini(prompt, systemInstruction, jsonMode);
    } catch (geminiErr: unknown) {
      const errMsg = geminiErr instanceof Error ? geminiErr.message : String(geminiErr);
      if (errMsg.includes('429')) {
        geminiQuotaExhausted = true;
        if (typeof window !== 'undefined') {
          try {
            sessionStorage.setItem('safar_gemini_429', 'true');
          } catch {}
        }
      }
      if (getActiveGroqKey()) {
        return await callGroq(prompt, systemInstruction, jsonMode);
      }
      throw geminiErr;
    }
  }

  if (getActiveGroqKey()) {
    return await callGroq(prompt, systemInstruction, jsonMode);
  }

  throw new Error('No AI provider key active in client vault.');
}

/**
 * 1. Generate Full Multi-Day Itinerary (AI when key provided, or Live Geo + Grounded Engine)
 */
export async function generateClientItinerary(params: {
  origin?: string;
  destination: string;
  startDate: string;
  endDate: string;
  travelers: number | string;
  budget: number | string;
  currency: string;
  interests?: string[];
  dietary?: string;
  accessibility?: string;
  routeMode?: string;
  transportMode?: string;
}): Promise<{
  corrected_destination: string;
  days: any[];
  transitAdvice?: string;
}> {
  const originCity = sanitizePromptInput(params.origin?.trim() || 'India', 80);
  const destinationClean = sanitizePromptInput(params.destination, 100);
  const interestsList =
    params.interests && params.interests.length > 0
      ? params.interests.join(', ')
      : 'Cultural heritage, scenic landmarks, local cuisine, photography';

  const systemInstruction = `You are Safar AI's geospatial travel synthesis engine.
CRITICAL RULES:
1. ALWAYS use authentic place names of real landmarks, temples, viewpoints, and restaurants in ${destinationClean}.
2. Provide accurate latitude/longitude coordinates.
3. Use strict 12-hour clock format (e.g. "06:30 AM", "01:00 PM").
4. Output valid JSON ONLY matching the required schema.`;

  const prompt = `Synthesize a realistic itinerary for ${destinationClean}.
Origin: ${originCity}
Dates: ${params.startDate} to ${params.endDate}
Travelers: ${params.travelers}
Total Planned Budget: ${params.currency} ${params.budget}
Preferred Transport Mode: ${params.transportMode || 'Best Available'}
Interests: ${interestsList}
Dietary: ${params.dietary || 'None specified'}
Accessibility & Pacing: ${params.accessibility || 'Standard'}

Return JSON ONLY:
{
  "corrected_destination": "Full City/Destination Name, State/Country",
  "transitAdvice": "Brief practical advice on reaching here from ${originCity}",
  "days": [
    {
      "day_number": 1,
      "date": "${params.startDate}",
      "title": "Inspiring Day Title",
      "activities": [
        {
          "time": "09:00 AM",
          "title": "Activity title",
          "description": "Authentic description",
          "place_name": "Real Place Name",
          "category": "sightseeing",
          "estimated_cost": 500,
          "duration_minutes": 90,
          "latitude": 21.5160,
          "longitude": 71.8540,
          "is_optional": false
        }
      ]
    }
  ]
}`;

  const rawJson = await callAiWithCascade(prompt, systemInstruction, true);
  const cleanJson = rawJson.replace(/```json\n?|\n?```/g, '').trim();
  return JSON.parse(cleanJson);
}

/**
 * 2. Generate Destination Dossier for /explore (AI + Wikipedia Live + Encyclopedic Dossier)
 */
export async function generateClientExploreDossier(
  destination: string,
  currency: string = 'INR'
): Promise<any> {
  if (hasClientAiCredentials()) {
    try {
      const systemInstruction = `You are Safar AI's World Knowledge Dossier Curator.
Always provide real, named attractions and restaurants. Output valid JSON ONLY.`;

      const prompt = `Create an exhaustive travel and gastronomy dossier for "${sanitizePromptInput(destination, 100)}". Currency: ${currency}.
Return JSON ONLY with keys: name, country, region, isDomestic, tagline, overview, idealDuration, bestMonths, climateVibe, touristPlaces ([{name,category,description,bestTimeToVisit}]), iconicRestaurants ([{name,cuisineType,mustTryDishes,dietaryTags,atmosphere}]), localCuisine, secretExperiences ([{title,description,insiderTip}]), travelTips, budgetTiers ({backpacker,comfortable,luxury}), transitGateway, visaAndPermits, coordinates ({lat,lng}).`;

      const rawJson = await callAiWithCascade(prompt, systemInstruction, true);
      const cleanJson = rawJson.replace(/```json\n?|\n?```/g, '').trim();
      const parsed = JSON.parse(cleanJson);
      if (parsed && parsed.name && parsed.touristPlaces && parsed.touristPlaces.length > 0) {
        return parsed;
      }
    } catch {
      // Fall through to live public enrichment
    }
  }

  // Enrich encyclopedic dossier with live Wikipedia REST + Geosearch + OpenStreetMap
  const base = getEncyclopedicDossierFallback(destination, currency);
  try {
    const geo = await fetchLiveGeocode(destination);
    const liveWiki = await fetchLiveDestinationIntel(
      destination,
      geo?.latitude ?? base.coordinates?.lat,
      geo?.longitude ?? base.coordinates?.lng
    );

    if (liveWiki) {
      if (liveWiki.extract && liveWiki.extract.length > 80) {
        base.overview = `${liveWiki.extract}\n\n${base.overview}`;
      }
      if (liveWiki.nearbyAttractions.length > 0 && base.touristPlaces.length < 4) {
        for (const item of liveWiki.nearbyAttractions.slice(0, 4)) {
          if (!base.touristPlaces.some((p: any) => p.name.toLowerCase() === item.title.toLowerCase())) {
            base.touristPlaces.push({
              name: item.title,
              category: 'Verified Regional Landmark (Live Wiki Geo)',
              description: `Verified geospatial point of interest located ${(item.distMeters / 1000).toFixed(1)} km from ${destination} center.`,
              bestTimeToVisit: 'Morning or Golden Hour',
            });
          }
        }
      }
    }
    if (geo) {
      base.coordinates = { lat: geo.latitude, lng: geo.longitude };
    }
  } catch {
    // Base encyclopedic dossier already grounded
  }

  return base;
}

/**
 * 3. Copilot Chat Assistant for /copilot (Uses BYOK LLM when present, else smart live advisor)
 */
export async function chatWithClientCopilot(
  message: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }> = [],
  tripContext?: any
): Promise<string> {
  if (hasClientAiCredentials()) {
    const systemInstruction = `You are SAFAR Copilot, an expert AI travel companion.
${tripContext ? `Active Trip Context: Destination: ${tripContext.destination}, Dates: ${tripContext.startDate} to ${tripContext.endDate}, Budget: ${tripContext.currency} ${tripContext.budget}` : ''}
Provide direct, concise, practical guidance.`;

    const conversationHistory = history
      .slice(-6)
      .map((h) => `${h.role === 'user' ? 'Traveler' : 'Copilot'}: ${h.content}`)
      .join('\n');

    const prompt = `${conversationHistory ? `Previous conversation:\n${conversationHistory}\n\n` : ''}Traveler's current question: ${sanitizePromptInput(message, 1500)}`;
    return await callAiWithCascade(prompt, systemInstruction, false);
  }

  // Zero-key intelligent response enriched with live Wikipedia/Nominatim lookup
  const cleanQ = sanitizePromptInput(message, 400);
  const destHint = tripContext?.destination || 'your destination';
  const liveIntel = await fetchLiveDestinationIntel(destHint).catch(() => null);

  if (liveIntel?.extract) {
    const spots = liveIntel.nearbyAttractions
      .slice(0, 4)
      .map((a) => `- **${a.title}** (${(a.distMeters / 1000).toFixed(1)} km from center)`)
      .join('\n');
    return `### Live Travel Guidance for **${liveIntel.title}**\n\n${liveIntel.extract}\n\n${
      spots ? `**Nearby Verified Landmarks:**\n${spots}\n\n` : ''
    }> 💡 *Tip:* Add a personal Gemini or Groq key in [Settings](/settings) for custom conversational itinerary rewriting, or open **Bookings & Passes** for live Google Flights, Open-Meteo weather, and OpenSky flight tracking.`;
  }

  return `Here is practical guidance for **${destHint}** regarding *"${cleanQ}"*:\n\n- Check **Bookings & Passes** for live Open-Meteo weather, OSRM highway transfers, and OpenSky flight telemetry.\n- Track every rupee cleanly in **Trip Finance** with decimal-exact math.\n- Add a Gemini or Groq API key in **Settings** (stored locally on your device) anytime for full conversational LLM reasoning.`;
}

/**
 * 4. Multilingual Translation with Real-Time MyMemory Public API + Optional AI Nuance
 */
export async function translateWithClientAi(
  text: string,
  targetLanguage: string,
  sourceLanguage: string = 'Auto-detect'
): Promise<{
  translatedText: string;
  transliteration?: string | null;
  culturalNote?: string | null;
}> {
  if (hasClientAiCredentials()) {
    try {
      const prompt = `Translate this text accurately for a traveler:
Source Language: ${sourceLanguage}
Target Language: ${targetLanguage}
Text to Translate: "${sanitizePromptInput(text, 500)}"
Respond ONLY with valid JSON:
{
  "translatedText": "natural traveler translation",
  "transliteration": "pronunciation guide in Latin alphabet or null",
  "culturalNote": "brief practical advice or null"
}`;
      const raw = await callAiWithCascade(prompt, 'You are an expert multilingual translation engine for international travelers.', true);
      const clean = raw.replace(/```json\n?|\n?```/g, '').trim();
      return JSON.parse(clean);
    } catch {
      // Fall back to MyMemory live public translation API
    }
  }

  const liveTr = await fetchLivePublicTranslation(text, targetLanguage, sourceLanguage);
  if (liveTr) {
    return {
      translatedText: liveTr.translatedText,
      transliteration: null,
      culturalNote: `Live translation via ${liveTr.provider}.`,
    };
  }

  throw new Error('Translation service temporarily unreachable.');
}
