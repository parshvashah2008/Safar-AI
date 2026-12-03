'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, ArrowRight, Lock, Mail, ShieldCheck, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { signUpWithEmail } from '@/lib/auth/session';

export default function RegisterPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);
    try {
      await signUpWithEmail(name, email, password);
      router.push('/trips');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to register account.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-3xl border border-ivory-300 dark:border-[#1e2e26] bg-white dark:bg-[#121c17] p-8 shadow-card space-y-6">
      <div className="space-y-1 text-center">
        <h1 className="font-editorial text-2xl sm:text-3xl font-medium tracking-tight text-ink dark:text-[#edf2ee]">
          Start Your Journey
        </h1>
        <p className="text-xs text-ink-400 dark:text-[#8ca397]">
          Create your personal Safar AI workspace with salted credential security.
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
          <Label htmlFor="name">Full Name</Label>
          <div className="relative">
            <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-400" />
            <Input
              id="name"
              type="text"
              required
              placeholder="e.g. Parshva Shah"
              className="pl-9"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="email">Email Address</Label>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-400" />
            <Input
              id="email"
              type="email"
              required
              placeholder="you@domain.com"
              className="pl-9"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="password">Password (min 8 chars)</Label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-400" />
            <Input
              id="password"
              type="password"
              required
              minLength={8}
              placeholder="At least 8 characters"
              className="pl-9"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
        </div>

        <Button type="submit" disabled={loading} className="w-full text-xs gap-1 shadow-sm bg-[#0d5c48] hover:bg-[#094032] text-white">
          <span>{loading ? 'Provisioning Secure Workspace...' : 'Create Travel Account'}</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Button>
      </form>

      <div className="pt-4 border-t border-ivory-200 dark:border-[#1e2e26] text-center text-xs text-ink-400 dark:text-[#8ca397]">
        Already have a Safar account?{' '}
        <Link href="/login" className="font-semibold text-teal-700 dark:text-emerald-400 hover:underline">
          Sign In
        </Link>
      </div>

      <div className="rounded-xl bg-ivory-100 dark:bg-[#18251f] p-3 text-[11px] text-ink-500 dark:text-[#8ca397] flex items-center justify-center gap-1.5">
        <ShieldCheck className="h-4 w-4 text-teal-600 dark:text-emerald-400" />
        <span>PBKDF2 100k-iteration SHA-256 salted credential protection</span>
      </div>
    </div>
  );
}
