'use client';
import { withWorkspaceAccess } from '@/components/workspace-access';

import { useRouter } from 'next/navigation';
import { useEffect, useState, useSyncExternalStore } from 'react';
import DashboardOverview from './dashboard-overview';
import { ApiError, clearSessionAccessToken, dashboardApi } from './api';
import type { DashboardSummary, UserProfile } from './dashboard-types';

function getTimeGreeting() {
  if (typeof window === 'undefined') return 'Good afternoon';
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function KpiIcon({ kind }: { kind: 'projects' | 'active' | 'requirements' | 'notifications' }) {
  const paths = { projects: <><path d="M4 7.5h16M5.5 4h13l1.5 3.5v12.5H4V7.5L5.5 4Z" /><path d="M8 11h8M8 15h5" /></>, active: <><circle cx="12" cy="12" r="8.5" /><path d="m8.5 12 2.3 2.3 4.8-5" /></>, requirements: <><path d="M6 3.5h8l4 4v13H6z" /><path d="M14 3.5v4h4M9 12h6M9 16h6" /></>, notifications: <><path d="M18 9.5a6 6 0 0 0-12 0c0 6-2.5 6.5-2.5 8h17c0-1.5-2.5-2-2.5-8Z" /><path d="M10 21h4" /></> };
  return <svg aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24">{paths[kind]}</svg>;
}

function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [error, setError] = useState('');
  const greeting = useSyncExternalStore(() => () => undefined, getTimeGreeting, () => 'Good afternoon');

  useEffect(() => {
    let cancelled = false;
    async function loadOverview() {
      try {
        const [profile, dashboardSummary] = await Promise.all([
          dashboardApi<UserProfile>('/api/auth/me'),
          dashboardApi<DashboardSummary>('/api/dashboard/summary'),
        ]);
        if (!cancelled) {
          setUser(profile);
          setSummary(dashboardSummary);
        }
      } catch (requestError) {
        if (!cancelled) {
          if (requestError instanceof ApiError && (requestError.status === 401 || requestError.status === 403)) {
            clearSessionAccessToken();
            router.replace('/login');
          } else setError('We could not load your workspace. Please try again.');
        }
      }
    }
    void loadOverview();
    return () => { cancelled = true; };
  }, [router]);

  if (error) return <div className="rounded-2xl border border-red-400/20 bg-red-400/[0.08] p-6 text-sm text-red-300" role="alert">{error}</div>;
  if (!user || !summary) return <div className="space-y-6 animate-pulse"><div className="h-28 rounded-2xl bg-white/[0.06]" /><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[1, 2, 3, 4].map((item) => <div className="h-32 rounded-2xl bg-white/[0.06]" key={item} />)}</div></div>;

  const firstName = user.full_name.split(/\s+/)[0] || 'there';
  return <>
    <div className="mb-6"><div className="min-w-0"><h1 className="dashboard-page-title text-3xl sm:text-4xl">{greeting}, {firstName}.</h1><p className="mt-3 max-w-xl text-sm leading-6 text-slate-400">Welcome back. Here&apos;s your project and requirements overview.</p></div></div>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[{ label: 'Total projects', value: summary.total_projects, note: `${summary.projects_by_status.active ?? 0} active · ${summary.projects_by_status.completed ?? 0} completed`, icon: 'projects' as const }, { label: 'Active projects', value: summary.projects_by_status.active ?? 0, note: `${summary.projects_by_status.on_hold ?? 0} on hold`, icon: 'active' as const }, { label: 'Total requirements', value: summary.total_requirements, note: `${summary.requirements_by_status.draft ?? 0} drafts · ${summary.requirements_by_status.approved ?? 0} approved`, icon: 'requirements' as const }, { label: 'Unread notifications', value: summary.unread_notifications, note: summary.unread_notifications ? 'Needs your attention' : 'All caught up', icon: 'notifications' as const }].map((stat) => <div className="min-h-[108px] rounded-xl border border-white/[0.08] bg-white/[0.045] p-4 shadow-sm" key={stat.label}><div className="flex items-center justify-between gap-3"><p className="text-xs font-medium text-slate-500">{stat.label}</p><span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-500/10 text-blue-300"><KpiIcon kind={stat.icon} /></span></div><div className="mt-2 flex items-end justify-between gap-3"><p className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">{stat.value}</p><p className="text-right text-[11px] text-slate-500">{stat.note}</p></div></div>)}</div>
    <DashboardOverview summary={summary} onOpenNotifications={() => router.push('/dashboard/notifications')} onOpenProject={(projectId) => router.push(`/dashboard/projects/${projectId}`)} onOpenProjects={() => router.push('/dashboard/projects')} onCreateProject={() => router.push('/dashboard/projects/new')} onAddRequirement={() => router.push('/dashboard/projects')} onOpenRequirements={() => router.push('/dashboard/requirements')} />
  </>;
}

export default withWorkspaceAccess(DashboardPage);
