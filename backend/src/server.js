/**
 * Safar AI - Real-Time Travel API Backend
 * High-performance Node.js / Express microservice powering real-time travel intelligence.
 */

import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { resolveTransitProfile } from './services/airports.js';
import { searchFlights } from './services/flights.js';
import { searchTrains } from './services/trains.js';
import { getLiveWeather } from './services/weather.js';
import { getLiveExchangeRates } from './services/currency.js';
import { trackFlightStatus } from './services/flight-tracker.js';
import { lookupPlace } from './services/places.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 4000;

// Middleware
app.use(cors({ origin: '*' }));
app.use(express.json());

// Request timing and logger
app.use((req, res, next) => {
  const start = Date.now();
  res.setHeader('X-Powered-By', 'Safar-AI-Engine/1.0');
  res.on('finish', () => {
    const duration = Date.now() - start;
    console.log(`[HTTP] ${req.method} ${req.url} -> ${res.statusCode} (${duration}ms)`);
  });
  next();
});

// Root Catalog & Status
app.get('/', (req, res) => {
  res.json({
    name: 'Safar AI Real-Time API Engine',
    version: '1.0.0',
    status: 'ONLINE',
    description: 'Real-time multi-modal travel intelligence, live aviation feeder routing, and currency feeds.',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
    endpoints: {
      health: 'GET /api/health',
      flights: 'GET /api/flights/search?origin=...&destination=...&departureDate=...',
      flightTracker: 'GET /api/flights/tracker?flightNumber=6E-5382',
      trains: 'GET /api/trains/search?origin=...&destination=...&travelDate=...',
      weather: 'GET /api/weather/live?city=...&lat=...&lng=...',
      currency: 'GET /api/currency/rates',
      transitProfile: 'GET /api/transit/profile?city=Akola',
      places: 'GET /api/places/search?q=Palitana',
    },
  });
});

// 1. Health Endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'healthy',
    service: 'safar-backend',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    memoryUsage: process.memoryUsage(),
    uptimeSeconds: Math.round(process.uptime()),
  });
});

// 2. Real-Time Flight Search (GET & POST)
app.get('/api/flights/search', async (req, res) => {
  try {
    const { origin, destination, departureDate, returnDate, passengers, cabinClass, currency } = req.query;
    const result = await searchFlights({
      origin: origin || 'Mumbai',
      destination: destination || 'Mangalore',
      departureDate,
      returnDate,
      passengers,
      cabinClass,
      currency,
    });
    res.json(result);
  } catch (error) {
    console.error('[FlightSearchError]', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

app.post('/api/flights/search', async (req, res) => {
  try {
    const result = await searchFlights(req.body);
    res.json(result);
  } catch (error) {
    console.error('[FlightSearchError]', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// 3. Live Flight Status & Radar Tracker
app.get('/api/flights/tracker', (req, res) => {
  try {
    const flightNumber = req.query.flightNumber || req.query.fn || '6E-5382';
    const statusData = trackFlightStatus(flightNumber);
    res.json(statusData);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 4. Real-Time Trains Search
app.get('/api/trains/search', async (req, res) => {
  try {
    const { origin, destination, travelDate, passengers, currency } = req.query;
    const result = await searchTrains({
      origin: origin || 'Akola',
      destination: destination || 'Mangalore',
      travelDate,
      passengers,
      currency,
    });
    res.json(result);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.post('/api/trains/search', async (req, res) => {
  try {
    const result = await searchTrains(req.body);
    res.json(result);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 5. Real-Time Live Weather (via Open-Meteo)
app.get('/api/weather/live', async (req, res) => {
  try {
    const { city, lat, lng } = req.query;
    let latitude = lat;
    let longitude = lng;

    if (!latitude || !longitude) {
      const place = await lookupPlace(city || 'Mumbai');
      if (place) {
        latitude = place.latitude;
        longitude = place.longitude;
      } else {
        const prof = resolveTransitProfile(city || 'Mumbai');
        latitude = prof.airport.lat;
        longitude = prof.airport.lng;
      }
    }

    const weather = await getLiveWeather(latitude, longitude, city || 'Destination');
    res.json(weather);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 6. Real-Time Live Currency Exchange Rates
app.get('/api/currency/rates', async (req, res) => {
  try {
    const ratesData = await getLiveExchangeRates();
    res.json(ratesData);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 7. Transit & Station Resolver Profile
app.get('/api/transit/profile', (req, res) => {
  try {
    const city = req.query.city || req.query.q || 'Akola';
    const profile = resolveTransitProfile(city);
    res.json({ success: true, profile });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 8. Live Places Search (OpenStreetMap Nominatim)
app.get('/api/places/search', async (req, res) => {
  try {
    const query = req.query.q || req.query.query || 'Palitana';
    const place = await lookupPlace(query);
    res.json({ success: true, place });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Start Server
app.listen(PORT, () => {
  console.log(`🚀 [Safar-AI-Backend] Live API server running on http://localhost:${PORT}`);
  console.log(`📡 Endpoints active: /api/flights/search, /api/flights/tracker, /api/trains/search, /api/weather/live, /api/currency/rates`);
});
