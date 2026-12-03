/**
 * SAFAR AI — Supabase Client & Cloud Sync Detector
 * Supports build-time environment keys and runtime user-connected Supabase project credentials.
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let cachedClient: SupabaseClient | null = null;
let cachedEndpointKey = '';

export function getSupabaseConfig(): { url: string; anonKey: string; isConfigured: boolean } {
  let url = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
  let anonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();

  if (typeof window !== 'undefined') {
    const customUrl = localStorage.getItem('safar_supabase_url')?.trim();
    const customKey = localStorage.getItem('safar_supabase_anon_key')?.trim();
    if (customUrl && customKey) {
      url = customUrl;
      anonKey = customKey;
    }
  }

  const isConfigured = Boolean(url.startsWith('https://') && anonKey.length > 20);
  return { url, anonKey, isConfigured };
}

export function getSupabaseBrowserClient(): SupabaseClient | null {
  const { url, anonKey, isConfigured } = getSupabaseConfig();
  if (!isConfigured) return null;

  const key = `${url}::${anonKey.slice(0, 12)}`;
  if (cachedClient && cachedEndpointKey === key) {
    return cachedClient;
  }

  cachedClient = createClient(url, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  cachedEndpointKey = key;
  return cachedClient;
}

export function resetSupabaseClientCache() {
  cachedClient = null;
  cachedEndpointKey = '';
}
