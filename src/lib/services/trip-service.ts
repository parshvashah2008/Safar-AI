import { generateId, daysBetween, dateRange } from '@/lib/utils';
import { formatTo12Hour } from '@/lib/utils/time-format';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import { getActiveSession } from '@/lib/auth/session';
import type { Trip, ItineraryDay, ItineraryStop, AIItineraryDay } from '@/types';

const STORAGE_KEY_TRIPS = 'safar_trips_v1';
const STORAGE_KEY_DAYS = 'safar_days_v1';
const STORAGE_KEY_STOPS = 'safar_stops_v1';

// In-memory cache
const memoryTrips = new Map<string, Trip>();
const memoryDays = new Map<string, ItineraryDay[]>();
const memoryStops = new Map<string, ItineraryStop[]>();

function getStorage(): Storage | null {
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

function persistAll() {
  const storage = getStorage();
  if (!storage) return;
  try {
    const tripsArr = Array.from(memoryTrips.values());
    const daysObj: Record<string, ItineraryDay[]> = {};
    const stopsObj: Record<string, ItineraryStop[]> = {};

    memoryDays.forEach((v, k) => {
      daysObj[k] = v;
    });
    memoryStops.forEach((v, k) => {
      stopsObj[k] = v;
    });

    storage.setItem(STORAGE_KEY_TRIPS, JSON.stringify(tripsArr));
    storage.setItem(STORAGE_KEY_DAYS, JSON.stringify(daysObj));
    storage.setItem(STORAGE_KEY_STOPS, JSON.stringify(stopsObj));
  } catch (err) {
    console.warn('Failed to persist to localStorage:', err);
  }
}

function syncFromStorage() {
  const storage = getStorage();
  if (!storage) return;
  try {
    const tripsRaw = storage.getItem(STORAGE_KEY_TRIPS);
    if (tripsRaw) {
      const tripsArr: Trip[] = JSON.parse(tripsRaw);
      if (Array.isArray(tripsArr)) {
        tripsArr.forEach((t) => memoryTrips.set(t.id, t));
      }
    }

    const daysRaw = storage.getItem(STORAGE_KEY_DAYS);
    if (daysRaw) {
      const daysObj: Record<string, ItineraryDay[]> = JSON.parse(daysRaw);
      Object.entries(daysObj).forEach(([k, v]) => memoryDays.set(k, v));
    }

    const stopsRaw = storage.getItem(STORAGE_KEY_STOPS);
    if (stopsRaw) {
      const stopsObj: Record<string, ItineraryStop[]> = JSON.parse(stopsRaw);
      Object.entries(stopsObj).forEach(([k, v]) => memoryStops.set(k, v));
    }
  } catch (err) {
    console.warn('Failed to read from localStorage:', err);
  }
}

function initializeDemoData() {
  syncFromStorage();
  const legacyIds = ['demo-jaipur-2026', 'demo-bali-2026', 'demo-kyoto-2026'];
  let cleansed = false;
  for (const id of legacyIds) {
    if (memoryTrips.has(id)) {
      memoryTrips.delete(id);
      memoryDays.delete(id);
      memoryStops.delete(id);
      cleansed = true;
    }
  }
  if (cleansed) {
    persistAll();
  }
}

export function createLocalStarterItinerary(
  tripId: string,
  destination: string,
  startDate: string,
  endDate: string,
  _interests: string[]
): { days: ItineraryDay[]; stops: ItineraryStop[] } {
  const dates = dateRange(startDate, endDate);

  const days: ItineraryDay[] = dates.map((date, index) => ({
    id: generateId(),
    trip_id: tripId,
    date,
    day_number: index + 1,
    title: index === 0 ? `Arrival in ${destination}` : `Day ${index + 1} in ${destination}`,
    notes: null,
  }));

  const stops: ItineraryStop[] = [];
  return { days, stops };
}

export async function getTrips(userId?: string): Promise<Trip[]> {
  initializeDemoData();
  syncFromStorage();

  const sb = getSupabaseBrowserClient();
  const session = getActiveSession();
  if (sb && session?.mode === 'supabase') {
    try {
      const { data } = await sb
        .from('trips')
        .select('*')
        .eq('user_id', session.id)
        .order('created_at', { ascending: false });

      if (Array.isArray(data)) {
        data.forEach((row) => {
          const trip: Trip = {
            id: row.id,
            user_id: row.user_id,
            destination: row.destination,
            country: row.country,
            start_date: row.start_date,
            end_date: row.end_date,
            travelers: Number(row.travelers),
            budget: Number(row.budget),
            currency: row.currency,
            interests: row.interests || [],
            dietary: row.dietary || null,
            accessibility: row.accessibility || null,
            cover_image: row.cover_image || null,
            status: row.status,
            created_at: row.created_at,
            updated_at: row.updated_at,
          };
          memoryTrips.set(trip.id, trip);
        });
        persistAll();
      }
    } catch {
      // Fallback to local
    }
  }

  const all = Array.from(memoryTrips.values());
  all.sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());
  if (!userId) return all;
  return all.filter((t) => t.user_id === userId);
}

export async function getTripById(tripId: string): Promise<Trip | null> {
  initializeDemoData();
  syncFromStorage();

  let found: Trip | null = memoryTrips.get(tripId) || null;

  if (!found) {
    const sb = getSupabaseBrowserClient();
    const session = getActiveSession();
    if (sb && session?.mode === 'supabase') {
      try {
        const { data } = await sb.from('trips').select('*').eq('id', tripId).maybeSingle();
        if (data) {
          found = {
            ...data,
            travelers: Number(data.travelers),
            budget: Number(data.budget),
          } as Trip;
          memoryTrips.set(found.id, found);
          persistAll();
        }
      } catch {}
    }
  }

  if (found && typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem('safar_last_active_trip_id', found.id);
    } catch {}
  }

  return found;
}

export async function createTrip(
  data: Omit<Trip, 'id' | 'created_at' | 'updated_at' | 'user_id'> & { user_id?: string },
  initialAIDays?: AIItineraryDay[]
): Promise<Trip> {
  initializeDemoData();
  syncFromStorage();

  const session = getActiveSession();
  const sb = getSupabaseBrowserClient();
  const id = generateId();
  const now = new Date().toISOString();

  const trip: Trip = {
    user_id: session?.id || 'usr_me',
    ...data,
    id,
    created_at: now,
    updated_at: now,
  };

  if (sb && session?.mode === 'supabase') {
    try {
      const { data: inserted, error } = await sb
        .from('trips')
        .insert({
          id: trip.id,
          user_id: session.id,
          destination: trip.destination,
          country: trip.country,
          start_date: trip.start_date,
          end_date: trip.end_date,
          travelers: trip.travelers,
          budget: trip.budget,
          currency: trip.currency,
          interests: trip.interests,
          dietary: trip.dietary,
          accessibility: trip.accessibility,
          cover_image: trip.cover_image,
          status: trip.status,
        })
        .select()
        .single();
      if (!error && inserted) {
        trip.id = inserted.id;
      }
    } catch {}
  }

  memoryTrips.set(trip.id, trip);

  if (initialAIDays && initialAIDays.length > 0) {
    await applyAIItinerary(trip.id, initialAIDays, trip.currency);
  } else {
    const { days, stops } = createLocalStarterItinerary(trip.id, trip.destination, trip.start_date, trip.end_date, trip.interests);
    memoryDays.set(trip.id, days);
    memoryStops.set(trip.id, stops);
  }

  persistAll();

  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem('safar_last_active_trip_id', trip.id);
    } catch {}
  }

  return trip;
}

export async function applyAIItinerary(
  tripId: string,
  aiDays: AIItineraryDay[],
  currency: string = 'INR'
): Promise<{ days: ItineraryDay[]; stops: ItineraryStop[] }> {
  const days: ItineraryDay[] = [];
  const stops: ItineraryStop[] = [];
  const session = getActiveSession();
  const sb = getSupabaseBrowserClient();

  aiDays.forEach((aiDay, dayIndex) => {
    const dayId = generateId();
    days.push({
      id: dayId,
      trip_id: tripId,
      date: aiDay.date,
      day_number: dayIndex + 1,
      title: aiDay.title || `Day ${dayIndex + 1}`,
      notes: null,
    });

    if (Array.isArray(aiDay.activities)) {
      aiDay.activities.forEach((act, actIndex) => {
        stops.push({
          id: generateId(),
          day_id: dayId,
          trip_id: tripId,
          time: formatTo12Hour(act.time || '10:00 AM'),
          title: act.title,
          description: act.description || null,
          place_id: act.place_name || null,
          latitude: act.latitude ?? null,
          longitude: act.longitude ?? null,
          duration_minutes: act.duration_minutes ?? 60,
          estimated_cost: act.estimated_cost ?? null,
          currency: currency as any,
          category: act.category,
          is_optional: Boolean(act.is_optional),
          is_completed: false,
          booking_ref: null,
          sort_order: actIndex + 1,
        });
      });
    }
  });

  memoryDays.set(tripId, days);
  memoryStops.set(tripId, stops);
  persistAll();

  if (sb && session?.mode === 'supabase') {
    try {
      await sb.from('itinerary_stops').delete().eq('trip_id', tripId).eq('user_id', session.id);
      await sb.from('itinerary_days').delete().eq('trip_id', tripId).eq('user_id', session.id);
      if (days.length > 0) {
        await sb.from('itinerary_days').insert(
          days.map((d) => ({ ...d, user_id: session.id }))
        );
      }
      if (stops.length > 0) {
        await sb.from('itinerary_stops').insert(
          stops.map((s) => ({ ...s, user_id: session.id }))
        );
      }
    } catch {}
  }

  return { days, stops };
}

export async function getTripItinerary(tripId: string): Promise<{
  days: ItineraryDay[];
  stops: ItineraryStop[];
}> {
  initializeDemoData();
  syncFromStorage();

  const localDays = memoryDays.get(tripId) ?? [];
  const localStops = memoryStops.get(tripId) ?? [];

  if (localDays.length === 0) {
    const sb = getSupabaseBrowserClient();
    const session = getActiveSession();
    if (sb && session?.mode === 'supabase') {
      try {
        const [{ data: daysData }, { data: stopsData }] = await Promise.all([
          sb.from('itinerary_days').select('*').eq('trip_id', tripId).order('day_number', { ascending: true }),
          sb.from('itinerary_stops').select('*').eq('trip_id', tripId).order('sort_order', { ascending: true }),
        ]);
        if (Array.isArray(daysData) && daysData.length > 0) {
          memoryDays.set(tripId, daysData as ItineraryDay[]);
          memoryStops.set(tripId, (stopsData || []) as ItineraryStop[]);
          persistAll();
          return {
            days: daysData as ItineraryDay[],
            stops: (stopsData || []) as ItineraryStop[],
          };
        }
      } catch {}
    }
  }

  return { days: localDays, stops: localStops };
}

export async function addItineraryStop(
  tripIdOrStop: string | Omit<ItineraryStop, 'id' | 'is_completed' | 'sort_order'>,
  maybeStop?: Omit<ItineraryStop, 'id' | 'is_completed' | 'sort_order'>
): Promise<ItineraryStop> {
  initializeDemoData();
  syncFromStorage();
  const stop = typeof tripIdOrStop === 'string' ? maybeStop! : tripIdOrStop;
  const tripStops = memoryStops.get(stop.trip_id) ?? [];
  const newStop: ItineraryStop = {
    ...stop,
    id: generateId(),
    is_completed: false,
    sort_order: tripStops.length + 1,
  };
  tripStops.push(newStop);
  memoryStops.set(stop.trip_id, tripStops);
  persistAll();

  const sb = getSupabaseBrowserClient();
  const session = getActiveSession();
  if (sb && session?.mode === 'supabase') {
    await sb.from('itinerary_stops').insert({ ...newStop, user_id: session.id }).then(() => {});
  }

  return newStop;
}

export async function toggleStopCompleted(arg1: string, arg2?: string): Promise<boolean> {
  initializeDemoData();
  syncFromStorage();
  const allStops = Array.from(memoryStops.values()).flat();
  const stop = allStops.find((s) => s.id === arg1 || s.id === arg2);
  if (!stop) return false;
  stop.is_completed = !stop.is_completed;
  persistAll();

  const sb = getSupabaseBrowserClient();
  const session = getActiveSession();
  if (sb && session?.mode === 'supabase') {
    await sb
      .from('itinerary_stops')
      .update({ is_completed: stop.is_completed })
      .eq('id', stop.id)
      .eq('user_id', session.id)
      .then(() => {});
  }

  return stop.is_completed;
}

export async function deleteTrip(tripId: string): Promise<boolean> {
  initializeDemoData();
  syncFromStorage();
  const existed = memoryTrips.delete(tripId);
  memoryDays.delete(tripId);
  memoryStops.delete(tripId);
  persistAll();

  const sb = getSupabaseBrowserClient();
  const session = getActiveSession();
  if (sb && session?.mode === 'supabase') {
    await sb.from('trips').delete().eq('id', tripId).eq('user_id', session.id).then(() => {});
  }

  return existed;
}

export function exportWorkspaceSnapshot(): string {
  if (typeof window === 'undefined') return '{}';
  const payload = {
    exportedAt: new Date().toISOString(),
    version: '2.0',
    trips: JSON.parse(localStorage.getItem(STORAGE_KEY_TRIPS) || '[]'),
    days: JSON.parse(localStorage.getItem(STORAGE_KEY_DAYS) || '{}'),
    stops: JSON.parse(localStorage.getItem(STORAGE_KEY_STOPS) || '{}'),
    expenses: JSON.parse(localStorage.getItem('safar_expenses_v1') || '[]'),
    bookings: JSON.parse(localStorage.getItem('safar_user_bookings') || '[]'),
    wallets: JSON.parse(localStorage.getItem('safar_wallets_v2') || '{}'),
    walletTxns: JSON.parse(localStorage.getItem('safar_wallet_txns_v2') || '{}'),
  };
  return JSON.stringify(payload, null, 2);
}

export function importWorkspaceSnapshot(jsonRaw: string): { importedTrips: number } {
  if (typeof window === 'undefined') throw new Error('Browser environment required.');
  const parsed = JSON.parse(jsonRaw);
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.trips)) {
    throw new Error('Invalid Safar AI backup file format.');
  }
  localStorage.setItem(STORAGE_KEY_TRIPS, JSON.stringify(parsed.trips || []));
  localStorage.setItem(STORAGE_KEY_DAYS, JSON.stringify(parsed.days || {}));
  localStorage.setItem(STORAGE_KEY_STOPS, JSON.stringify(parsed.stops || {}));
  if (Array.isArray(parsed.expenses)) localStorage.setItem('safar_expenses_v1', JSON.stringify(parsed.expenses));
  if (Array.isArray(parsed.bookings)) localStorage.setItem('safar_user_bookings', JSON.stringify(parsed.bookings));
  if (parsed.wallets) localStorage.setItem('safar_wallets_v2', JSON.stringify(parsed.wallets));
  if (parsed.walletTxns) localStorage.setItem('safar_wallet_txns_v2', JSON.stringify(parsed.walletTxns));

  memoryTrips.clear();
  memoryDays.clear();
  memoryStops.clear();
  syncFromStorage();
  return { importedTrips: parsed.trips.length };
}
