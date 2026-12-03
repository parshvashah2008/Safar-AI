'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, ArrowRight, Cloud, Lock, Mail, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { signInWithEmail } from '@/lib/auth/session';
import { getSupabaseConfig } from '@/lib/supabase/client';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('traveler@safar.ai');
  const [password, setPassword] = useState('SafarTravel#2026');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [cloudReady, setCloudReady] = useState(false);

  useEffect(() => {
    setCloudReady(getSupabaseConfig().isConfigured);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);
    try {
      await signInWithEmail(email, password);
      router.push('/trips');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to sign in. Please check credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-3xl border border-ivory-300 dark:border-[#1e2e26] bg-white dark:bg-[#121c17] p-8 shadow-card space-y-6">
      <div className="space-y-1 text-center">
        <h1 className="font-editorial text-2xl sm:text-3xl font-medium tracking-tight text-ink dark:text-[#edf2ee]">
          Welcome Back
        </h1>
        <p className="text-xs text-ink-400 dark:text-[#8ca397]">
          Sign in to sync your journeys, expense ledgers, and flight passes.
        </p>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-red-300 bg-red-50 dark:bg-red-950/40 dark:border-red-800/50 p-3 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="email">Email Address</Label>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-400" />
            <Input
              id="email"
              type="email"
              required
              autoComplete="email"
              className="pl-9"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Password</Label>
            <Link href="/settings" className="text-[11px] text-teal-600 dark:text-emerald-400 hover:underline">
              Configure Cloud Sync
            </Link>
          </div>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-400" />
            <Input
              id="password"
              type="password"
              required
              minLength={6}
              autoComplete="current-password"
              className="pl-9"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
        </div>

        <Button type="submit" disabled={loading} className="w-full text-xs gap-1 shadow-sm bg-[#0d5c48] hover:bg-[#094032] text-white">
          <span>{loading ? 'Verifying Credentials...' : 'Sign In to Travel Space'}</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Button>
      </form>

      <div className="pt-4 border-t border-ivory-200 dark:border-[#1e2e26] text-center text-xs text-ink-400 dark:text-[#8ca397]">
        Don’t have an account yet?{' '}
        <Link href="/register" className="font-semibold text-teal-700 dark:text-emerald-400 hover:underline">
          Create one now
        </Link>
      </div>

      <div className="rounded-xl bg-ivory-100 dark:bg-[#18251f] p-3 text-[11px] text-ink-500 dark:text-[#8ca397] flex items-center justify-center gap-1.5">
        {cloudReady ? (
          <>
            <Cloud className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <span>Supabase Cloud PostgreSQL Auth Connected</span>
          </>
        ) : (
          <>
            <ShieldCheck className="h-4 w-4 text-teal-600 dark:text-emerald-400" />
            <span>Protected by PBKDF2-SHA256 Local Vault • Connect Supabase in Settings anytime</span>
          </>
        )}
      </div>
    </div>
  );
}
