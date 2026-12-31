'use client';
import { WorkspaceAccess } from '@/components/workspace-access';

import { workspaceFor } from '@/components/role-routing';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import ThemeToggle from '@/components/theme-toggle';
import ArvesMark from '@/components/arves-mark';
import { ApiError, clearSessionAccessToken, dashboardApi, logoutApi } from './api';
import { saveAuthenticatedAccount } from './account-store';
import type { DashboardNotification, UserProfile } from './dashboard-types';
import { useCollaborationPolling } from '@/lib/use-collaboration-polling';

const navigationGroups = [
  { label: 'WORKSPACE', items: [{ label: 'Overview', href: '/dashboard', icon: 'overview' }, { label: 'My Projects', href: '/dashboard/projects', icon: 'projects' }, { label: 'Create New Project', href: '/dashboard/projects/new', icon: 'create' }, { label: 'Requirements', href: '/dashboard/requirements', icon: 'requirements' }] },
  { label: 'ACCOUNT', items: [{ label: 'Notifications', href: '/dashboard/notifications', icon: 'notifications' }, { label: 'Profile', href: '/dashboard/profile', icon: 'profile' }] },
];
const navigation = navigationGroups.flatMap((group) => group.items);

type NavIconName = 'overview' | 'projects' | 'create' | 'requirements' | 'notifications' | 'profile';

function NavIcon({ name }: { name: NavIconName }) {
  const paths = {
    overview: <><rect x="4" y="4" width="6" height="6" rx="1" /><rect x="14" y="4" width="6" height="6" rx="1" /><rect x="4" y="14" width="6" height="6" rx="1" /><rect x="14" y="14" width="6" height="6" rx="1" /></>,
    projects: <><path d="M4 7.5h16M5.5 4h13l1.5 3.5v12.5H4V7.5L5.5 4Z" /><path d="M8 11h8M8 15h5" /></>,
    create: <><rect x="4" y="4" width="16" height="16" rx="3" /><path d="M12 8v8M8 12h8" /></>,
    requirements: <><path d="M6 3.5h8l4 4v13H6z" /><path d="M14 3.5v4h4M9 12h6M9 16h6" /></>,
    notifications: <><path d="M18 9.5a6 6 0 0 0-12 0c0 6-2.5 6.5-2.5 8h17c0-1.5-2.5-2-2.5-8Z" /><path d="M10 21h4" /></>,
    profile: <><circle cx="12" cy="8" r="3.5" /><path d="M5 20c.8-3.3 3.1-5 7-5s6.2 1.7 7 5" /></>,
  };
  return <svg aria-hidden="true" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24">{paths[name]}</svg>;
}

function BellIcon() {
  return <NavIcon name="notifications" />;
}

function SwitchProfileIcon() {
  return <svg aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24"><path d="M16 3h5v5M20.5 3.5 14 10" /><path d="M8 21H3v-5M3.5 20.5 10 14" /></svg>;
}

function initials(name: string) {
  return name.split(' ').filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Date unavailable' : new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(date);
}

function getActiveNavigationHref(pathname: string) {
  if (pathname === '/dashboard') return '/dashboard';
  if (pathname === '/dashboard/projects/new') return '/dashboard/projects/new';
  if (pathname === '/dashboard/projects' || pathname.startsWith('/dashboard/projects/')) return '/dashboard/projects';
  if (pathname === '/dashboard/requirements' || pathname.startsWith('/dashboard/requirements/')) return '/dashboard/requirements';
  if (pathname === '/dashboard/notifications' || pathname.startsWith('/dashboard/notifications/')) return '/dashboard/notifications';
  if (pathname === '/dashboard/profile' || pathname.startsWith('/dashboard/profile/')) return '/dashboard/profile';
  if (pathname === '/dashboard/switch-profile') return '/dashboard/switch-profile';
  return undefined;
}

function clearSessionAndRedirect(router: ReturnType<typeof useRouter>) {
  clearSessionAccessToken();
  router.replace('/login');
}

export default function DashboardShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [identityUnavailable, setIdentityUnavailable] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState<DashboardNotification[]>([]);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [sidebarAccountOpen, setSidebarAccountOpen] = useState(false);
  const [headerAccountOpen, setHeaderAccountOpen] = useState(false);
  const headerActionsRef = useRef<HTMLDivElement>(null);
  const sidebarAccountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleUserUpdate(event: Event) {
      const detail = (event as CustomEvent<Partial<UserProfile>>).detail;
      if (detail && typeof detail.full_name === 'string' && typeof detail.email === 'string' && typeof detail.role === 'string') {
        const { full_name, email, role } = detail;
        setUser((current) => current ? { ...current, full_name, email, role } : current);
      }
    }

    window.addEventListener('arves-user-updated', handleUserUpdate);
    return () => window.removeEventListener('arves-user-updated', handleUserUpdate);
  }, []);

  useCollaborationPolling(async () => {
    const count = await dashboardApi<{ unread_count: number }>('/api/notifications/unread-count');
    setUnreadCount(count.unread_count);
  }, { enabled: Boolean(user), dependencyKey: user?.user_id || '', intervalMs: 10000 });

  useEffect(() => {
    let cancelled = false;
    async function loadIdentity() {
      try {
        const [profile, count] = await Promise.all([
          dashboardApi<UserProfile>('/api/auth/me'),
          dashboardApi<{ unread_count: number }>('/api/notifications/unread-count'),
        ]);
        if (!cancelled) {
          const destination = workspaceFor(profile.role);
          if (destination !== '/dashboard') { router.replace(destination); return; }
          setUser(profile);
          setUnreadCount(count.unread_count);
          saveAuthenticatedAccount(profile);

        }
      } catch (error) {
        if (!cancelled && error instanceof ApiError && (error.status === 401 || error.status === 403)) clearSessionAndRedirect(router);
        else if (!cancelled) setIdentityUnavailable(true);
      }
    }
    void loadIdentity();
    return () => { cancelled = true; };
  }, [router]);

  useEffect(() => {
    function closeMenus(event: MouseEvent) {
      const target = event.target as Node;
      if (!headerActionsRef.current?.contains(target)) {
        setNotificationOpen(false);
        setHeaderAccountOpen(false);
      }
      if (!sidebarAccountRef.current?.contains(target)) setSidebarAccountOpen(false);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setNotificationOpen(false);
        setHeaderAccountOpen(false);
        setSidebarAccountOpen(false);
      }
    }

    document.addEventListener('mousedown', closeMenus);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', closeMenus);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    async function refreshUnreadCount() {
      try {
        const count = await dashboardApi<{ unread_count: number }>('/api/notifications/unread-count');
        setUnreadCount(count.unread_count);
      } catch {
        // The identity request owns authentication redirects; this refresh is best effort.
      }
    }

    function handleNotificationChange() { void refreshUnreadCount(); }
    window.addEventListener('arves-notifications-changed', handleNotificationChange);
    return () => window.removeEventListener('arves-notifications-changed', handleNotificationChange);
  }, []);

  async function openNotifications() {
    if (notificationOpen) {
      setNotificationOpen(false);
      return;
    }
    setHeaderAccountOpen(false);
    setNotificationOpen(true);
    try {
      const items = await dashboardApi<DashboardNotification[]>('/api/notifications/');
      setNotifications(items.slice(0, 5));
    } catch (error) {
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) clearSessionAndRedirect(router);
    }
  }

  async function logout() {
    try { await logoutApi(); router.replace('/login'); }
    catch { setUser(null); setIdentityUnavailable(true); }
  }

  const activeHref = getActiveNavigationHref(pathname);
  const activeLabel = navigation.find((item) => item.href === activeHref)?.label || (activeHref === '/dashboard/switch-profile' ? 'Switch Profile' : 'Overview');

  if (!user) {
    return <main className="flex min-h-screen items-center justify-center bg-[var(--theme-page)] text-[var(--theme-text)]">
      {identityUnavailable ? <div role="alert">Session verification unavailable. <button className="underline" onClick={() => window.location.reload()}>Try again</button></div> : <p role="status">Checking workspace access…</p>}{children}
    </main>;
  }


  return (
    <main className="arves-dashboard min-h-screen min-w-0 overflow-x-clip bg-slate-50 font-['Segoe_UI_Variable','Segoe_UI',Arial,sans-serif] text-slate-900">
      <div className="pointer-events-none fixed inset-0 overflow-hidden"><div className="absolute -left-40 -top-40 h-[32rem] w-[32rem] rounded-full bg-blue-600/[0.06] blur-3xl" /><div className="absolute -bottom-40 right-0 h-[30rem] w-[30rem] rounded-full bg-cyan-500/[0.04] blur-3xl" /></div>
      <aside className={`fixed inset-y-0 left-0 z-40 flex w-[256px] flex-col border-r px-5 py-5 backdrop-blur-xl transition-[width,padding,transform] duration-300 md:translate-x-0 ${sidebarCollapsed ? 'md:w-[72px] md:px-3' : 'md:w-[256px] md:px-5'} ${mobileNavOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <Link aria-label="Go to ARVES Dashboard Home" className={`group flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 outline-none transition hover:bg-blue-500/10 focus-visible:ring-2 focus-visible:ring-blue-400 ${sidebarCollapsed ? 'md:justify-center' : ''}`} href="/dashboard" onClick={() => setMobileNavOpen(false)}>
          <ArvesMark />
          <span className={sidebarCollapsed ? 'md:hidden' : ''}><span className="block text-sm font-bold tracking-[0.12em] text-slate-100">ARVES</span></span>
        </Link>
        <nav className="mt-8 space-y-6" aria-label="Workspace navigation">
          {navigationGroups.map((group) => <div key={group.label}><div className={`mb-3 px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500 ${sidebarCollapsed ? 'md:hidden' : ''}`}>{group.label}</div><div className="space-y-1">{group.items.map((item) => <Link aria-current={activeHref === item.href ? 'page' : undefined} className={`sidebar-nav-link group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${sidebarCollapsed ? 'md:justify-center' : ''} ${activeHref === item.href ? 'sidebar-nav-link-active' : 'sidebar-nav-link-inactive'}`} href={item.href} key={item.href} onClick={() => setMobileNavOpen(false)} title={sidebarCollapsed ? item.label : undefined}><span className="flex h-5 w-5 shrink-0 items-center justify-center">{typeof item.icon === 'string' ? <NavIcon name={item.icon as NavIconName} /> : item.icon}</span><span className={sidebarCollapsed ? 'md:hidden' : ''}>{item.label}</span></Link>)}</div></div>)}
        </nav>
        <div className="relative mt-auto border-t border-white/[0.08] pt-5" ref={sidebarAccountRef}>
          <button aria-expanded={sidebarAccountOpen} aria-label="Open sidebar account menu" className={`flex w-full items-center gap-3 rounded-xl bg-white/[0.05] p-3 text-left transition hover:bg-white/[0.09] ${sidebarCollapsed ? 'md:justify-center md:bg-transparent md:p-0' : ''}`} onClick={() => setSidebarAccountOpen((open) => !open)} type="button"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-cyan-400 text-xs font-bold text-white">{user ? initials(user.full_name) : 'AR'}</span><span className={`min-w-0 flex-1 ${sidebarCollapsed ? 'md:hidden' : ''}`}><span className="block truncate text-sm font-semibold text-slate-100">{user?.full_name || 'Loading profile'}</span><span className="block truncate text-xs text-slate-400">{user?.email || 'ARVES member'}</span></span></button>
          {sidebarAccountOpen && <div className={`mb-2 mt-2 rounded-xl border border-white/[0.1] bg-[#0f1c33] p-2 shadow-xl ${sidebarCollapsed ? 'md:absolute md:bottom-20 md:left-20 md:w-48' : ''}`}><Link className="block rounded-lg px-3 py-2 text-sm text-slate-200 hover:bg-white/[0.08]" href="/dashboard/profile" onClick={() => setSidebarAccountOpen(false)}>Profile</Link><button className="block w-full rounded-lg px-3 py-2 text-left text-sm text-red-300 hover:bg-red-400/10" onClick={logout} type="button">Log out</button></div>}
        </div>
      </aside>
      <button aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'} className={`sidebar-toggle fixed top-5 z-50 hidden h-9 w-9 items-center justify-center rounded-lg transition-[left,transform] duration-300 md:flex ${sidebarCollapsed ? 'left-[56px]' : 'left-[240px]'}`} onClick={() => setSidebarCollapsed((collapsed) => !collapsed)} type="button">{sidebarCollapsed ? '›' : '‹'}</button>
      {mobileNavOpen && <button aria-label="Close navigation" className="fixed inset-0 z-30 bg-black/50 md:hidden" onClick={() => setMobileNavOpen(false)} type="button" />}
      <div className={`relative min-h-screen min-w-0 transition-[margin-left] duration-300 ${sidebarCollapsed ? 'md:ml-[72px]' : 'md:ml-[256px]'}`}>
        <header className="flex h-[64px] min-w-0 items-center justify-between border-b px-5 sm:px-8 lg:px-10"><div className="flex min-w-0 items-center gap-3"><button aria-label="Open navigation" className="rounded-lg p-2 text-slate-400 hover:bg-white/[0.06] hover:text-white md:hidden" onClick={() => setMobileNavOpen(true)} type="button">☰</button><div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-700 dark:text-slate-200">{activeLabel}</p></div></div><div className="relative flex shrink-0 items-center gap-2 sm:gap-3" ref={headerActionsRef}><ThemeToggle /><button aria-expanded={notificationOpen} aria-label="Open notification preview" className="relative rounded-xl border border-white/[0.08] p-2 text-slate-400 transition hover:border-blue-400/40 hover:bg-white/[0.05] hover:text-white" onClick={() => void openNotifications()} type="button"><BellIcon />{unreadCount > 0 && <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-blue-500 px-1 text-[10px] font-bold text-white">{unreadCount > 99 ? '99+' : unreadCount}</span>}</button><button aria-expanded={headerAccountOpen} aria-label="Open account menu" className={`hidden h-8 w-8 items-center justify-center rounded-full text-xs font-bold text-blue-300 transition sm:flex ${headerAccountOpen ? 'bg-blue-600/30 ring-2 ring-blue-400/50' : 'bg-blue-600/20 hover:bg-blue-600/30'}`} onClick={() => { setHeaderAccountOpen((open) => !open); setNotificationOpen(false); }} type="button">{user ? initials(user.full_name) : 'AR'}</button>{notificationOpen && <div className="absolute right-10 top-12 z-50 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-white/[0.1] bg-[#0f1c33] p-3 shadow-2xl"><div className="flex items-center justify-between px-2 py-1"><p className="text-sm font-semibold text-slate-100">Recent notifications</p><span className="text-xs text-slate-500">{unreadCount} unread</span></div><div className="mt-2 space-y-1">{notifications.length ? notifications.map((item) => <div className="rounded-xl px-2 py-2 hover:bg-white/[0.06]" key={item.id}><p className="truncate text-xs font-semibold text-slate-200">{item.title}</p><p className="mt-1 line-clamp-2 text-xs text-slate-400">{item.message}</p><p className="mt-1 text-[10px] text-slate-500">{formatDate(item.created_at)}</p></div>) : <p className="px-2 py-4 text-xs text-slate-500">No notifications yet.</p>}</div><Link className="mt-2 block rounded-lg px-2 py-2 text-center text-xs font-semibold text-blue-300 hover:bg-blue-500/10" href="/dashboard/notifications" onClick={() => setNotificationOpen(false)}>View All Notifications</Link></div>}{headerAccountOpen && <div className="absolute right-0 top-12 z-50 w-52 rounded-xl border border-white/[0.1] bg-[#0f1c33] p-2 shadow-2xl"><Link className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-200 hover:bg-white/[0.08]" href="/dashboard/profile" onClick={() => setHeaderAccountOpen(false)}>Profile</Link><Link className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-200 hover:bg-white/[0.08]" href="/dashboard/switch-profile" onClick={() => setHeaderAccountOpen(false)}><SwitchProfileIcon />Switch Profile</Link><button className="block w-full rounded-lg px-3 py-2 text-left text-sm text-red-300 hover:bg-red-400/10" onClick={logout} type="button">Log out</button></div>}</div></header>
        <section className="mx-auto w-full max-w-[1450px] px-5 py-7 sm:px-8 lg:px-10 lg:py-9"><WorkspaceAccess value={true}>{children}</WorkspaceAccess></section>
      </div>
    </main>
  );
}
