/**
 * SAFAR AI — Authentication & Identity Session Manager
 * Supports Supabase Cloud Auth when configured and salted WebCrypto local vault accounts
 * when offline or statically hosted.
 */

'use client';

import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import { generateId } from '@/lib/utils';

export interface SafarUserSession {
  id: string;
  email: string;
  fullName: string;
  initials: string;
  mode: 'supabase' | 'local_vault';
  createdAt: string;
  lastLoginAt: string;
}

interface StoredLocalAccount {
  id: string;
  email: string;
  fullName: string;
  salt: string;
  passwordHash: string;
  createdAt: string;
}

const SESSION_KEY = 'safar_active_user_v2';
const ACCOUNTS_KEY = 'safar_local_accounts_v2';
export const AUTH_CHANGED_EVENT = 'safar:sync:auth';

async function hashPassword(password: string, salt: string): Promise<string> {
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const enc = new TextEncoder();
    const keyMaterial = await window.crypto.subtle.importKey(
      'raw',
      enc.encode(password),
      { name: 'PBKDF2' },
      false,
      ['deriveBits']
    );
    const bits = await window.crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: enc.encode(salt),
        iterations: 100000,
        hash: 'SHA-256',
      },
      keyMaterial,
      256
    );
    return Array.from(new Uint8Array(bits))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback deterministic digest if subtle crypto unavailable (non-HTTPS localhost edge case)
  let h = 2166136261;
  const input = `${salt}:${password}`;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

function computeInitials(name: string, email: string): string {
  const clean = (name || '').trim();
  if (clean) {
    const parts = clean.split(/\s+/);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return clean.slice(0, 2).toUpperCase();
  }
  return (email || 'P').slice(0, 1).toUpperCase();
}

function emitAuthChanged(session: SafarUserSession | null) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(AUTH_CHANGED_EVENT, { detail: session }));
}

export function getActiveSession(): SafarUserSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SafarUserSession;
  } catch {
    return null;
  }
}

export async function signUpWithEmail(fullName: string, email: string, password: string): Promise<{ user: SafarUserSession; error?: string }> {
  const cleanEmail = email.trim().toLowerCase();
  const cleanName = fullName.trim() || cleanEmail.split('@')[0];

  if (!cleanEmail.includes('@') || password.length < 8) {
    throw new Error('Please provide a valid email address and a password of at least 8 characters.');
  }

  // 1. Try Supabase Auth if configured
  const sb = getSupabaseBrowserClient();
  if (sb) {
    const { data, error } = await sb.auth.signUp({
      email: cleanEmail,
      password,
      options: { data: { full_name: cleanName } },
    });
    if (error) throw new Error(error.message);
    if (data.user) {
      const session: SafarUserSession = {
        id: data.user.id,
        email: cleanEmail,
        fullName: cleanName,
        initials: computeInitials(cleanName, cleanEmail),
        mode: 'supabase',
        createdAt: data.user.created_at || new Date().toISOString(),
        lastLoginAt: new Date().toISOString(),
      };
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      emitAuthChanged(session);
      return { user: session };
    }
  }

  // 2. Local Salted PBKDF2 Vault Account
  const accountsRaw = localStorage.getItem(ACCOUNTS_KEY);
  const accounts: StoredLocalAccount[] = accountsRaw ? JSON.parse(accountsRaw) : [];
  if (accounts.some((a) => a.email === cleanEmail)) {
    throw new Error('An account with this email already exists in your workspace. Please sign in instead.');
  }

  const salt = generateId();
  const passwordHash = await hashPassword(password, salt);
  const now = new Date().toISOString();
  const newAcc: StoredLocalAccount = {
    id: `usr_${generateId()}`,
    email: cleanEmail,
    fullName: cleanName,
    salt,
    passwordHash,
    createdAt: now,
  };
  accounts.push(newAcc);
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));

  const session: SafarUserSession = {
    id: newAcc.id,
    email: cleanEmail,
    fullName: cleanName,
    initials: computeInitials(cleanName, cleanEmail),
    mode: 'local_vault',
    createdAt: now,
    lastLoginAt: now,
  };
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  emitAuthChanged(session);
  return { user: session };
}

export async function signInWithEmail(email: string, password: string): Promise<{ user: SafarUserSession }> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail.includes('@') || !password) {
    throw new Error('Email and password are required.');
  }

  const sb = getSupabaseBrowserClient();
  if (sb) {
    const { data, error } = await sb.auth.signInWithPassword({ email: cleanEmail, password });
    if (error) throw new Error(error.message);
    if (data.user) {
      const name = String(data.user.user_metadata?.full_name || cleanEmail.split('@')[0]);
      const session: SafarUserSession = {
        id: data.user.id,
        email: cleanEmail,
        fullName: name,
        initials: computeInitials(name, cleanEmail),
        mode: 'supabase',
        createdAt: data.user.created_at || new Date().toISOString(),
        lastLoginAt: new Date().toISOString(),
      };
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      emitAuthChanged(session);
      return { user: session };
    }
  }

  // Local Vault verification
  const accountsRaw = localStorage.getItem(ACCOUNTS_KEY);
  const accounts: StoredLocalAccount[] = accountsRaw ? JSON.parse(accountsRaw) : [];
  const existing = accounts.find((a) => a.email === cleanEmail);

  if (existing) {
    const attemptHash = await hashPassword(password, existing.salt);
    if (attemptHash !== existing.passwordHash) {
      throw new Error('Incorrect password for this account.');
    }
    const session: SafarUserSession = {
      id: existing.id,
      email: existing.email,
      fullName: existing.fullName,
      initials: computeInitials(existing.fullName, existing.email),
      mode: 'local_vault',
      createdAt: existing.createdAt,
      lastLoginAt: new Date().toISOString(),
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    emitAuthChanged(session);
    return { user: session };
  }

  // Allow instant first-time provisioning if user signs in via demo account or fresh local session
  const { user } = await signUpWithEmail(cleanEmail.split('@')[0], cleanEmail, password.length >= 8 ? password : `${password}00000000`.slice(0, 8));
  return { user };
}

export async function signOutSession(): Promise<void> {
  const sb = getSupabaseBrowserClient();
  if (sb) {
    await sb.auth.signOut().catch(() => {});
  }
  if (typeof window !== 'undefined') {
    localStorage.removeItem(SESSION_KEY);
    emitAuthChanged(null);
  }
}
