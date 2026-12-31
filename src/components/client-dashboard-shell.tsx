'use client';
import { WorkspaceAccess } from '@/components/workspace-access';

import { initials, refreshCount, updatedClient } from '@/app/client/dashboard/workspace-state';
import ArvesMark from '@/components/arves-mark';
import ThemeToggle from '@/components/theme-toggle';
import { workspaceFor } from '@/components/role-routing';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, dashboardApi, logoutApi } from '@/app/dashboard/api';
import { saveAuthenticatedAccount } from '@/app/dashboard/account-store';
import type { DashboardNotification, UserProfile } from '@/app/dashboard/dashboard-types';
import { useCollaborationPolling } from '@/lib/use-collaboration-polling';

type NavIconName = 'overview' | 'projects' | 'notifications' | 'profile';
type NavItem = { label: string; href: string; icon: NavIconName };
type NavGroup = { label: string; items: NavItem[] };
const navigationGroups: NavGroup[] = [
  { label: 'WORKSPACE', items: [{ label: 'Overview', href: '/client/dashboard', icon: 'overview' as const }, { label: 'My Projects', href: '/client/dashboard/projects', icon: 'projects' as const }] },
  { label: 'ACCOUNT', items: [{ label: 'Notifications', href: '/client/dashboard/notifications', icon: 'notifications' as const }, { label: 'Profile', href: '/client/dashboard/profile', icon: 'profile' as const }] },
];

function NavIcon({ name }: { name: NavIconName }) {
  const paths = {
    overview: <><rect x="4" y="4" width="6" height="6" rx="1" /><rect x="14" y="4" width="6" height="6" rx="1" /><rect x="4" y="14" width="6" height="6" rx="1" /><rect x="14" y="14" width="6" height="6" rx="1" /></>,
    projects: <><path d="M4 7.5h16M5.5 4h13l1.5 3.5v12.5H4V7.5L5.5 4Z" /><path d="M8 11h8M8 15h5" /></>,
    notifications: <><path d="M18 9.5a6 6 0 0 0-12 0c0 6-2.5 6.5-2.5 8h17c0-1.5-2.5-2-2.5-8Z" /><path d="M10 21h4" /></>,
    profile: <><circle cx="12" cy="8" r="3.5" /><path d="M5 20c.8-3.3 3.1-5 7-5s6.2 1.7 7 5" /></>,
  };
  return <svg aria-hidden="true" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24">{paths[name]}</svg>;
}


function formatDate(value: string) { const date = new Date(value); return Number.isNaN(date.getTime()) ? 'Date unavailable' : new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(date); }
function activeHref(pathname: string) {
  if (pathname === '/client/dashboard') return '/client/dashboard';
  if (pathname === '/client/dashboard/projects' || pathname.startsWith('/client/dashboard/projects/')) return '/client/dashboard/projects';
  if (pathname.startsWith('/client/dashboard/notifications')) return '/client/dashboard/notifications';
  if (pathname.startsWith('/client/dashboard/profile') || pathname.startsWith('/client/dashboard/switch-profile')) return '/client/dashboard/profile';
  return undefined;
}

export default function ClientDashboardShell({ children }: { children: React.ReactNode }) {
  // Next keeps the layout mounted for Client-to-Client switches. Discard all account state.
  const [session, setSession] = useState(0);
  useEffect(() => {
    function switched() { setSession(value => value + 1); }
    window.addEventListener('arves-account-changed', switched);
    return () => window.removeEventListener('arves-account-changed', switched);
  }, []);
  return <ClientSession key={session}>{children}</ClientSession>;
}

function ClientSession({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [unreadCount, setUnreadCount] = useState<number | null>(null);
  const countRequest = useRef(0);
  const active = useRef(false);
  const [notifications, setNotifications] = useState<DashboardNotification[]>([]);
  const [error, setError] = useState('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [sidebarAccountOpen, setSidebarAccountOpen] = useState(false);
  const [headerAccountOpen, setHeaderAccountOpen] = useState(false);
  const actionsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    active.current = true;
    dashboardApi<UserProfile>('/api/auth/me')
      .then(profile => {
        if (cancelled) return;
        if (workspaceFor(profile.role) !== '/client/dashboard') { router.replace(workspaceFor(profile.role)); return; }
        setUser(profile); saveAuthenticatedAccount(profile);
      })
      .catch((requestError: unknown) => {
        if (cancelled) return;
        if (requestError instanceof ApiError && (requestError.status === 401 || requestError.status === 403)) router.replace('/login');
        else setError('Unable to verify workspace access.');
      });
    return () => { cancelled = true; active.current = false; };
  }, [router]);

  useEffect(() => {
    function closeMenus(event: MouseEvent) { if (!actionsRef.current?.contains(event.target as Node)) { setNotificationOpen(false); setHeaderAccountOpen(false); } }
    function closeOnEscape(event: KeyboardEvent) { if (event.key === 'Escape') { setNotificationOpen(false); setHeaderAccountOpen(false); setSidebarAccountOpen(false); setMobileNavOpen(false); } }
    document.addEventListener('mousedown', closeMenus); document.addEventListener('keydown', closeOnEscape);
    return () => { document.removeEventListener('mousedown', closeMenus); document.removeEventListener('keydown', closeOnEscape); };
  }, []);

  useEffect(() => {
    if (!user) return;
    function onProfile(event: Event) {
      if (!active.current || !user) return;
      const next = updatedClient(user, (event as CustomEvent<Partial<UserProfile>>).detail);
      if (!next) return;
      setUser(next);
      saveAuthenticatedAccount(next);
    }
    window.addEventListener('arves-user-updated', onProfile);
    return () => window.removeEventListener('arves-user-updated', onProfile);
  }, [user]);

  const deny = useCallback(() => {
    active.current = false;
    setUser(null);
    router.replace('/login');
  }, [router]);

  const refreshUnread = useCallback(async () => {
    if (!active.current) return;
    const request = ++countRequest.current;
    await refreshCount(
      () => dashboardApi<{ unread_count: number }>('/api/notifications/unread-count'),
      () => active.current && request === countRequest.current,
      setUnreadCount, deny,
    );
  }, [deny]);

  const userId = user?.user_id;
  useCollaborationPolling(refreshUnread, { enabled: Boolean(userId), dependencyKey: userId, intervalMs: 10000 });

  useEffect(() => {
    if (!userId) return;
    function refresh() { void refreshUnread().catch(() => undefined); }
    refresh();
    window.addEventListener('arves-notifications-changed', refresh);
    return () => window.removeEventListener('arves-notifications-changed', refresh);
  }, [userId, refreshUnread]);

  async function openNotifications() {
    setNotificationOpen((open) => !open); setHeaderAccountOpen(false);
    if (!notificationOpen) {
      try {
        const items = await dashboardApi<DashboardNotification[]>('/api/notifications/');
        if (active.current) setNotifications(items.slice(0, 5));
      }
      catch (requestError: unknown) { if (active.current && requestError instanceof ApiError && (requestError.status === 401 || requestError.status === 403)) deny(); }
    }
  }

  async function logout() { try { await logoutApi(); active.current = false; setUser(null); setSidebarAccountOpen(false); setHeaderAccountOpen(false); router.replace('/login'); } catch { setError('Sign out failed. Please retry.'); } }
  const selected = activeHref(pathname);
  const title = navigationGroups.flatMap((group) => group.items).find((item) => item.href === selected)?.label || 'Overview';

  if (!user) return <main className="flex min-h-screen items-center justify-center bg-[var(--theme-page)] text-[var(--theme-text)]">{error ? <p role="alert">{error} <button className="underline" onClick={() => window.location.reload()} type="button">Try again</button></p> : <p role="status">Checking workspace access…</p>}{children}</main>;

  return <main className="arves-dashboard min-h-screen min-w-0 overflow-x-clip bg-slate-50 text-slate-900">
    <div className="pointer-events-none fixed inset-0 overflow-hidden"><div className="absolute -left-40 -top-40 h-[32rem] w-[32rem] rounded-full bg-blue-600/[0.06] blur-3xl" /><div className="absolute -bottom-40 right-0 h-[30rem] w-[30rem] rounded-full bg-cyan-500/[0.04] blur-3xl" /></div>
    <aside className={`fixed inset-y-0 left-0 z-40 flex w-[256px] flex-col border-r px-5 py-5 backdrop-blur-xl transition-[width,padding,transform] duration-300 md:translate-x-0 ${sidebarCollapsed ? 'md:w-[72px] md:px-3' : 'md:w-[256px] md:px-5'} ${mobileNavOpen ? 'translate-x-0' : '-translate-x-full'}`}>
      <Link aria-label="Go to ARVES Client Dashboard Home" className={`group flex items-center gap-3 rounded-xl px-3 py-2 outline-none transition hover:bg-blue-500/10 focus-visible:ring-2 focus-visible:ring-blue-400 ${sidebarCollapsed ? 'md:justify-center' : ''}`} href="/client/dashboard" onClick={() => setMobileNavOpen(false)}><ArvesMark /><span className={sidebarCollapsed ? 'md:hidden' : ''}><span className="block text-sm font-bold tracking-[0.12em] text-slate-100">ARVES</span></span></Link>
      <nav aria-label="Client navigation" className="mt-8 space-y-6">{navigationGroups.map((group) => <div key={group.label}><div className={`mb-3 px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500 ${sidebarCollapsed ? 'md:hidden' : ''}`}>{group.label}</div><div className="space-y-1">{group.items.map((item) => <Link aria-current={selected === item.href ? 'page' : undefined} className={`sidebar-nav-link group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${sidebarCollapsed ? 'md:justify-center' : ''} ${selected === item.href ? 'sidebar-nav-link-active' : 'sidebar-nav-link-inactive'}`} href={item.href} key={item.href} onClick={() => setMobileNavOpen(false)} title={sidebarCollapsed ? item.label : undefined}><span className="flex h-5 w-5 shrink-0 items-center justify-center"><NavIcon name={item.icon} /></span><span className={sidebarCollapsed ? 'md:hidden' : ''}>{item.label}</span></Link>)}</div></div>)}</nav>
      <div className="relative mt-auto border-t border-white/[0.08] pt-5"><button aria-expanded={sidebarAccountOpen} aria-label="Open client account menu" className={`flex w-full items-center gap-3 rounded-xl bg-white/[0.05] p-3 text-left transition hover:bg-white/[0.09] ${sidebarCollapsed ? 'md:justify-center md:bg-transparent md:p-0' : ''}`} onClick={() => setSidebarAccountOpen((open) => !open)} type="button"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-cyan-400 text-xs font-bold text-white">{initials(user.full_name)}</span><span className={`min-w-0 flex-1 ${sidebarCollapsed ? 'md:hidden' : ''}`}><span className="block truncate text-sm font-semibold text-slate-100">{user.full_name}</span><span className="block truncate text-xs text-slate-400">{user.email}</span></span></button>{sidebarAccountOpen && <div className="mb-2 mt-2 rounded-xl border border-white/[0.1] bg-[#0f1c33] p-2 shadow-xl"><Link className="block rounded-lg px-3 py-2 text-sm text-slate-200 hover:bg-white/[0.08]" href="/client/dashboard/profile" onClick={() => setSidebarAccountOpen(false)}>Profile</Link><Link className="block rounded-lg px-3 py-2 text-sm text-slate-200 hover:bg-white/[0.08]" href="/client/dashboard/switch-profile" onClick={() => setSidebarAccountOpen(false)}>Switch Profile</Link><button className="block w-full rounded-lg px-3 py-2 text-left text-sm text-red-300 hover:bg-red-400/10" onClick={logout} type="button">Log out</button></div>}</div>
    </aside>
    <button aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'} className={`sidebar-toggle fixed top-5 z-50 hidden h-9 w-9 items-center justify-center rounded-lg transition-[left] duration-300 md:flex ${sidebarCollapsed ? 'left-[56px]' : 'left-[240px]'}`} onClick={() => setSidebarCollapsed((collapsed) => !collapsed)} type="button">{sidebarCollapsed ? '›' : '‹'}</button>
    {mobileNavOpen && <button aria-label="Close navigation" className="fixed inset-0 z-30 bg-black/50 md:hidden" onClick={() => setMobileNavOpen(false)} type="button" />}
    <div className={`relative min-h-screen min-w-0 transition-[margin-left] duration-300 ${sidebarCollapsed ? 'md:ml-[72px]' : 'md:ml-[256px]'}`}><header className="flex h-[64px] min-w-0 items-center justify-between border-b px-5 sm:px-8 lg:px-10"><div className="flex min-w-0 items-center gap-3"><button aria-label="Open navigation" className="rounded-lg p-2 text-slate-400 hover:bg-white/[0.06] hover:text-white md:hidden" onClick={() => setMobileNavOpen(true)} type="button">☰</button><p className="truncate text-sm font-semibold text-slate-700 dark:text-slate-200">{title}</p></div><div className="relative flex shrink-0 items-center gap-2 sm:gap-3" ref={actionsRef}><ThemeToggle /><button aria-expanded={notificationOpen} aria-label="Open notification preview" className="relative rounded-xl border border-white/[0.08] p-2 text-slate-400 transition hover:border-blue-400/40 hover:bg-white/[0.05] hover:text-white" onClick={() => void openNotifications()} type="button"><NavIcon name="notifications" />{unreadCount !== null && unreadCount > 0 && <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-blue-500 px-1 text-[10px] font-bold text-white">{unreadCount > 99 ? '99+' : unreadCount}</span>}</button><button aria-expanded={headerAccountOpen} aria-label="Open account menu" className="hidden h-8 w-8 items-center justify-center rounded-full bg-blue-600/20 text-xs font-bold text-blue-300 transition hover:bg-blue-600/30 sm:flex" onClick={() => setHeaderAccountOpen((open) => !open)} type="button">{initials(user.full_name)}</button>{notificationOpen && <div className="absolute right-10 top-12 z-50 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-white/[0.1] bg-[#0f1c33] p-3 shadow-2xl"><div className="flex items-center justify-between px-2 py-1"><p className="text-sm font-semibold text-slate-100">Recent notifications</p><span className="text-xs text-slate-500">{unreadCount === null ? 'Unread count unavailable' : `${unreadCount} unread`}</span></div><div className="mt-2 space-y-1">{notifications.length ? notifications.map((item) => <div className="rounded-xl px-2 py-2 hover:bg-white/[0.06]" key={item.id}><p className="truncate text-xs font-semibold text-slate-200">{item.title}</p><p className="mt-1 line-clamp-2 text-xs text-slate-400">{item.message}</p><p className="mt-1 text-[10px] text-slate-500">{formatDate(item.created_at)}</p></div>) : <p className="px-2 py-4 text-xs text-slate-500">No notifications yet.</p>}</div><Link className="mt-2 block rounded-lg px-2 py-2 text-center text-xs font-semibold text-blue-300 hover:bg-blue-500/10" href="/client/dashboard/notifications" onClick={() => setNotificationOpen(false)}>View All Notifications</Link></div>}{headerAccountOpen && <div className="absolute right-0 top-12 z-50 w-52 rounded-xl border border-white/[0.1] bg-[#0f1c33] p-2 shadow-2xl"><Link className="block rounded-lg px-3 py-2 text-sm text-slate-200 hover:bg-white/[0.08]" href="/client/dashboard/profile" onClick={() => setHeaderAccountOpen(false)}>Profile</Link><Link className="block rounded-lg px-3 py-2 text-sm text-slate-200 hover:bg-white/[0.08]" href="/client/dashboard/switch-profile" onClick={() => setHeaderAccountOpen(false)}>Switch Profile</Link><button className="block w-full rounded-lg px-3 py-2 text-left text-sm text-red-300 hover:bg-red-400/10" onClick={logout} type="button">Log out</button></div>}</div></header><section className="mx-auto w-full max-w-[1450px] px-5 py-7 sm:px-8 lg:px-10 lg:py-9"><WorkspaceAccess value={true}>{children}</WorkspaceAccess></section></div>
  </main>;
}
