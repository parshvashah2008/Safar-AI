'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Cloud, HardDrive, Menu, MapPin } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { navItems } from '@/components/layout/sidebar';
import { NotificationPopover } from '@/components/layout/notification-popover';
import { ThemeToggle } from '@/components/layout/theme-toggle';
import { useActiveSearch } from '@/lib/services/sync-bus';
import { AUTH_CHANGED_EVENT, getActiveSession, type SafarUserSession } from '@/lib/auth/session';
import { getSupabaseConfig } from '@/lib/supabase/client';

interface TopbarProps {
  onOpenMobileNav: () => void;
}

export function Topbar({ onOpenMobileNav }: TopbarProps) {
  const pathname = usePathname();
  const { activeSearch } = useActiveSearch();
  const [session, setSession] = useState<SafarUserSession | null>(null);
  const [cloudConfigured, setCloudConfigured] = useState(false);

  useEffect(() => {
    setSession(getActiveSession());
    setCloudConfigured(getSupabaseConfig().isConfigured);

    const onAuth = () => setSession(getActiveSession());
    window.addEventListener(AUTH_CHANGED_EVENT, onAuth);
    return () => window.removeEventListener(AUTH_CHANGED_EVENT, onAuth);
  }, []);

  const currentItem = navItems.find(
    (item) => item.href === pathname || (item.href !== '/' && pathname.startsWith(item.href))
  );
  const pageTitle = currentItem ? currentItem.label : 'Journey View';

  return (
    <header className="sticky top-0 z-20 flex h-20 w-full items-center justify-between border-b border-[#e8e6df] dark:border-[#1e2e26] bg-[#ffffff]/85 dark:bg-[#121c17]/85 px-4 backdrop-blur-xl sm:px-8 transition-colors">
      <div className="flex items-center gap-3">
        <Button
          variant="ghost"
          size="icon"
          onClick={onOpenMobileNav}
          className="lg:hidden text-[#405048] hover:text-[#111a16] dark:text-[#8ca397] dark:hover:text-white"
          aria-label="Open mobile navigation"
        >
          <Menu className="h-5 w-5" />
        </Button>

        <div className="flex items-center gap-2 text-xs">
          <Link
            href="/"
            className="font-medium text-[#6c7d74] hover:text-[#0d5c48] dark:text-[#8ca397] dark:hover:text-emerald-400 transition-colors"
          >
            Safar AI
          </Link>
          <span className="text-[#c5c2b8] dark:text-[#33463c]">/</span>
          <span className="font-semibold text-[#111a16] dark:text-[#edf2ee] font-sans">{pageTitle}</span>

          {activeSearch.destination && (
            <Link
              href={`/plan?destination=${encodeURIComponent(activeSearch.destination)}&travelers=${activeSearch.travelers}&budget=${activeSearch.budget}`}
              className="ml-2 hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800/60 text-[#0d5c48] dark:text-emerald-300 font-semibold text-[11px] hover:bg-emerald-100 transition-colors shadow-2xs"
              title="Click to view or plan this journey"
            >
              <MapPin className="h-2.5 w-2.5 text-emerald-600 dark:text-emerald-400" />
              <span>{activeSearch.destination}</span>
            </Link>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
        {/* Live Sync Status Pill */}
        <Link
          href="/settings"
          className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#e8e6df] dark:border-[#1e2e26] bg-white/70 dark:bg-[#15221b] text-[10px] font-mono text-[#5f7067] dark:text-[#8ca397] hover:border-emerald-500/40 transition-colors"
          title={cloudConfigured ? 'Supabase PostgreSQL Sync Active' : 'Local Persistent Vault Active'}
        >
          {cloudConfigured ? (
            <>
              <Cloud className="h-3 w-3 text-emerald-500" />
              <span>CLOUD SYNC</span>
            </>
          ) : (
            <>
              <HardDrive className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
              <span>LOCAL VAULT</span>
            </>
          )}
        </Link>

        {/* Theme Switch Icon Button */}
        <div className="flex items-center shrink-0">
          <ThemeToggle variant="icon" />
        </div>

        {/* Interactive Notification Popover */}
        <div className="flex items-center shrink-0">
          <NotificationPopover />
        </div>

        <Link
          href={session ? '/settings' : '/login'}
          title={session ? `${session.fullName} (${session.email})` : 'Sign In / Profile Settings'}
          className="shrink-0"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-amber-100 to-amber-200 dark:from-amber-900/60 dark:to-amber-800/80 text-amber-900 dark:text-amber-200 border border-amber-300/80 dark:border-amber-700/60 font-sans text-xs font-bold hover:ring-2 hover:ring-emerald-600/40 transition-all shadow-2xs">
            {session?.initials || 'P'}
          </div>
        </Link>
      </div>
    </header>
  );
}
