/**
 * SAFAR AI — Travel Passes & Booking Vouchers Persistence Service
 * Stores vouchers in Supabase (when configured + signed in) with localStorage fallback.
 */

import { generateId } from '@/lib/utils';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import { getActiveSession } from '@/lib/auth/session';
import type { Booking, BookingStatus, BookingType } from '@/types';

const STORAGE_KEY_BOOKINGS = 'safar_user_bookings';

function readLocalBookings(): Booking[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_BOOKINGS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalBookings(list: Booking[]) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_KEY_BOOKINGS, JSON.stringify(list));
  } catch (err) {
    console.warn('Failed to persist bookings:', err);
  }
}

export async function getSavedBookings(): Promise<Booking[]> {
  const local = readLocalBookings();
  const sb = getSupabaseBrowserClient();
  const session = getActiveSession();

  if (sb && session?.mode === 'supabase') {
    try {
      const { data } = await sb
        .from('saved_passes')
        .select('*')
        .eq('user_id', session.id)
        .order('created_at', { ascending: false });

      if (Array.isArray(data)) {
        const mapped: Booking[] = data.map((row) => ({
          id: row.id,
          trip_id: row.trip_id,
          user_id: row.user_id,
          type: (row.type || 'other') as BookingType,
          provider: row.provider || 'Direct Provider',
          provider_ref: row.confirmation_code || null,
          title: row.title,
          status: (row.status === 'planned' ? 'initiated' : row.status || 'confirmed') as BookingStatus,
          amount: row.amount !== null ? Number(row.amount) : null,
          currency: row.currency || 'INR',
          check_in: row.booking_date ? `${row.booking_date}T10:00:00` : null,
          check_out: null,
          confirmation_code: row.confirmation_code || null,
          details: (row.metadata as Record<string, unknown>) || {},
          cancellation_policy: null,
          created_at: row.created_at,
          updated_at: row.created_at,
        }));
        writeLocalBookings(mapped);
        return mapped;
      }
    } catch {
      // Fallback to local storage
    }
  }

  return local;
}

export async function saveBookingPass(input: {
  trip_id: string;
  type: BookingType;
  title: string;
  provider: string;
  confirmation_code?: string | null;
  amount: number;
  currency: string;
  booking_date: string;
  status?: BookingStatus;
}): Promise<Booking> {
  const session = getActiveSession();
  const sb = getSupabaseBrowserClient();
  const now = new Date().toISOString();
  const confCode = input.confirmation_code || `SFR-${Date.now().toString(36).slice(-6).toUpperCase()}`;

  const item: Booking = {
    id: generateId(),
    trip_id: input.trip_id || 'general-trip',
    user_id: session?.id || 'usr_local',
    type: input.type,
    provider: input.provider,
    provider_ref: confCode,
    title: input.title,
    status: input.status || 'confirmed',
    amount: Math.round(Number(input.amount || 0) * 100) / 100,
    currency: input.currency || 'INR',
    check_in: input.booking_date ? `${input.booking_date}T10:00:00` : null,
    check_out: null,
    confirmation_code: confCode,
    details: { automatedVia: 'Safar AI Real-Time Booking Engine' },
    cancellation_policy: 'Standard policy applies via official provider',
    created_at: now,
    updated_at: now,
  };

  if (sb && session?.mode === 'supabase') {
    try {
      const { data, error } = await sb
        .from('saved_passes')
        .insert({
          id: item.id,
          trip_id: item.trip_id,
          user_id: session.id,
          type: item.type,
          title: item.title,
          provider: item.provider,
          confirmation_code: item.confirmation_code,
          amount: item.amount || 0,
          currency: item.currency || 'INR',
          booking_date: input.booking_date || now.split('T')[0],
          status: item.status === 'confirmed' ? 'confirmed' : 'planned',
        })
        .select()
        .single();
      if (!error && data) {
        item.id = data.id;
      }
    } catch {
      // Keep local fallback
    }
  }

  const existing = readLocalBookings();
  const updated = [item, ...existing];
  writeLocalBookings(updated);
  return item;
}

export async function removeBookingPass(id: string): Promise<void> {
  const existing = readLocalBookings().filter((b) => b.id !== id);
  writeLocalBookings(existing);

  const sb = getSupabaseBrowserClient();
  const session = getActiveSession();
  if (sb && session?.mode === 'supabase') {
    await sb.from('saved_passes').delete().eq('id', id).eq('user_id', session.id).then(() => {});
  }
}
