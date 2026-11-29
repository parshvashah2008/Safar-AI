/**
 * Safar AI - Real-Time Live Currency Exchange Rates
 * Fetches from real open financial APIs with in-memory caching and fallback.
 */

let cachedRates = {
  USD: 1,
  INR: 86.45,
  EUR: 0.94,
  GBP: 0.81,
  AED: 3.67,
  SGD: 1.34,
  THB: 34.65,
  JPY: 154.20,
  CHF: 0.88,
  AUD: 1.53,
  CAD: 1.39,
  SAR: 3.75,
};

let lastFetchedTime = 0;
const CACHE_TTL_MS = 3600 * 1000; // 1 hour

export async function getLiveExchangeRates() {
  const now = Date.now();
  if (now - lastFetchedTime < CACHE_TTL_MS && Object.keys(cachedRates).length > 5) {
    return {
      rates: cachedRates,
      lastUpdated: new Date(lastFetchedTime).toISOString(),
      isLive: true,
      cached: true,
    };
  }

  try {
    // Free open exchange rates endpoint (CORS-friendly, no API key required)
    const response = await fetch('https://open.er-api.com/v6/latest/USD', {
      headers: { 'User-Agent': 'Safar-AI-Backend/1.0' },
      signal: AbortSignal.timeout(4000),
    });

    if (response.ok) {
      const data = await response.json();
      if (data && data.rates) {
        cachedRates = { ...cachedRates, ...data.rates };
        lastFetchedTime = now;
        return {
          rates: cachedRates,
          lastUpdated: new Date(now).toISOString(),
          isLive: true,
          source: 'open.er-api.com',
        };
      }
    }
  } catch (err) {
    console.warn('[CurrencyService] Live fetch failed, trying secondary fallback:', err.message);
  }

  try {
    // Secondary open endpoint
    const res2 = await fetch('https://api.frankfurter.app/latest?from=USD', {
      headers: { 'User-Agent': 'Safar-AI-Backend/1.0' },
      signal: AbortSignal.timeout(3000),
    });
    if (res2.ok) {
      const d2 = await res2.json();
      if (d2 && d2.rates) {
        cachedRates = { ...cachedRates, ...d2.rates, USD: 1 };
        lastFetchedTime = now;
        return {
          rates: cachedRates,
          lastUpdated: new Date(now).toISOString(),
          isLive: true,
          source: 'frankfurter.app',
        };
      }
    }
  } catch (e) {
    console.warn('[CurrencyService] Secondary fallback failed:', e.message);
  }

  return {
    rates: cachedRates,
    lastUpdated: new Date().toISOString(),
    isLive: false,
    source: 'in-memory-baseline',
  };
}

export function convertCurrencyAmount(amountUSD, targetCurrency, rates = cachedRates) {
  const curr = (targetCurrency || 'INR').toUpperCase();
  const rate = rates[curr] || (curr === 'INR' ? 86.45 : 1);
  return Math.round(amountUSD * rate);
}
