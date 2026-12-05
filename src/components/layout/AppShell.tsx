'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  LogOut,
  Menu,
  X,
  LayoutDashboard,
  Users,
  Bot,
  Megaphone,
  PhoneCall,
  Wallet,
  Code2,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/cn';

// lucide-react icon components can't cross the server->client boundary as
// props (they're functions), so nav config lives here and layouts just pick
// a section name.
type NavItem = { href: string; label: string; icon: LucideIcon };
type NavGroup = { label: string | null; items: NavItem[] };

const NAV_SECTIONS: Record<
  'admin' | 'dashboard',
  NavGroup[]
> = {
  admin: [
    { label: null, items: [{ href: '/admin', label: 'Overview', icon: LayoutDashboard }] },
    {
      label: 'Manage',
      items: [
        { href: '/admin/users', label: 'Users', icon: Users },
        { href: '/admin/agents', label: 'Agents', icon: Bot },
        { href: '/admin/campaigns', label: 'Campaigns', icon: Megaphone },
        { href: '/admin/calls', label: 'Calls', icon: PhoneCall },
      ],
    },
    { label: 'System', items: [{ href: '/admin/developer', label: 'Developer', icon: Code2 }] },
  ],
  dashboard: [
    { label: null, items: [{ href: '/dashboard', label: 'Overview', icon: LayoutDashboard }] },
    {
      label: 'Workspace',
      items: [
        { href: '/dashboard/campaigns', label: 'Campaigns', icon: Megaphone },
        { href: '/dashboard/agents', label: 'Agents', icon: Bot },
      ],
    },
    {
      label: 'Activity',
      items: [
        { href: '/dashboard/calls', label: 'Calls', icon: PhoneCall },
        { href: '/dashboard/wallet', label: 'Wallet', icon: Wallet },
      ],
    },
    { label: 'System', items: [{ href: '/dashboard/developer', label: 'Developer', icon: Code2 }] },
  ],
};

export function AppShell({
  section,
  brandName,
  roleLabel,
  userName,
  userEmail,
  showDeveloper = true,
  children,
}: {
  section: keyof typeof NAV_SECTIONS;
  brandName: string;
  roleLabel: string;
  userName: string;
  userEmail: string;
  /** Feature-gates the Developer nav item (user dashboards only). */
  showDeveloper?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const groups = showDeveloper
    ? NAV_SECTIONS[section]
    : NAV_SECTIONS[section].map((group) => ({
        ...group,
        items: group.items.filter((item) => item.href !== '/dashboard/developer' && item.href !== '/admin/developer'),
      })).filter((group) => group.items.length > 0);

  const isActive = (href: string) =>
    href === '/admin' || href === '/dashboard' ? pathname === href : pathname.startsWith(href);

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
    router.refresh();
  }

  const initials = userName
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const nav = (
    <>
      {/* Brand identity block */}
      <div className="flex shrink-0 items-center gap-2.5 px-4 pb-4 pt-4">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-primary-soft ring-1 ring-inset ring-primary-soft-hover">
          <img src="/logo.svg" alt={brandName} className="size-[17px] object-contain" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-[13.5px] font-semibold leading-4 tracking-[-0.01em] text-foreground">
            {brandName}
          </p>
          <p className="mt-0.5 text-[10.5px] font-medium uppercase tracking-[0.09em] text-muted-foreground/70">
            {roleLabel === 'Admin' ? 'Admin console' : 'Workspace'}
          </p>
        </div>
      </div>

      {/* Grouped nav */}
      <nav className="flex-1 overflow-y-auto px-2 pb-2">
        {groups.map((group, gi) => (
          <div key={group.label ?? gi}>
            {group.label && (
              <p className="px-2 pb-1 pt-4 text-[10.5px] font-medium uppercase tracking-[0.09em] text-muted-foreground/60">
                {group.label}
              </p>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      'group flex h-[30px] items-center gap-2.5 rounded-md px-2 text-[13px] transition-colors duration-150',
                      active
                        ? 'bg-primary-soft text-primary-hover'
                        : 'text-muted-foreground hover:bg-surface-hover hover:text-foreground'
                    )}
                  >
                    <item.icon
                      className={cn(
                        'size-[15px] shrink-0 transition-colors duration-150',
                        active ? 'text-primary' : 'text-muted-foreground/80 group-hover:text-foreground'
                      )}
                    />
                    <span className={cn('truncate', active ? 'font-medium' : 'font-normal')}>
                      {item.label}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* User footer */}
      <div className="shrink-0 border-t border-border p-2.5">
        <div className="group flex items-center gap-2.5 rounded-lg p-1.5 transition-colors hover:bg-surface-hover">
          <div className="flex size-7.5 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary to-primary-hover text-[10px] font-semibold text-primary-foreground shadow-e1">
            {initials || 'U'}
          </div>
          <div className="min-w-0 flex-1" title={userEmail}>
            <p className="truncate text-[12.5px] font-medium leading-4 text-foreground">{userName}</p>
            <p className="mt-px truncate text-[10.5px] leading-3 text-muted-foreground">{roleLabel}</p>
          </div>
          <button
            onClick={logout}
            title="Log out"
            className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-danger-soft hover:text-danger"
          >
            <LogOut className="size-3.5" />
          </button>
        </div>
      </div>
    </>
  );

  return (
    <div className="flex min-h-screen bg-background">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-border bg-surface md:flex">
        {nav}
      </aside>

      {/* Mobile sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div className="absolute inset-0 bg-black/30 backdrop-blur-[2px] fade-in" onClick={() => setMobileOpen(false)} />
          <aside className="relative flex h-full w-60 flex-col bg-surface">
            <button
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-surface-hover"
            >
              <X className="size-4" />
            </button>
            {nav}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border bg-surface px-4 md:hidden">
          <button onClick={() => setMobileOpen(true)} className="text-foreground">
            <Menu className="size-5" />
          </button>
          <div className="flex items-center gap-2">
            <img src="/logo.svg" alt={brandName} className="size-6 rounded-md object-contain" />
            <span className="text-sm font-semibold">{brandName}</span>
          </div>
        </header>

        <main className="flex-1 overflow-x-hidden px-4 py-5 md:px-7 md:py-6">
          <div className="mx-auto w-full max-w-6xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
