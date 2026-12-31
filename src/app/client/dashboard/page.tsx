'use client';
import { withWorkspaceAccess } from '@/components/workspace-access';

import Link from 'next/link';
import { Resource, root, card, ProjectCard, type Project } from './resources';

type Task = { id: string; kind: 'intake' | 'clarification'; project_id: string; project_name: string; title: string; action_label: string; href: string; created_at: string };
type Summary = {
  joined: number;
  active: number;
  unread: number;
  pending_tasks: Task[];
  recent_projects: Project[];
  recent_notifications: { id: string; title: string; message: string; is_read: boolean; created_at: string; project_name?: string | null }[];
};

function activityDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Date unavailable' : new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(date);
}

function Overview() {
  return <section aria-label="Client workspace overview" className="w-full min-w-0 pb-8"><Resource<{ full_name: string; email: string }> path="/api/client/workspace">{(u) => <div className="mb-6"><h1 className="dashboard-page-title">Welcome back, {u.full_name.trim().split(/\s+/)[0] || 'there'}</h1></div>}</Resource><Resource<Summary> path="/api/client/summary">{(s) => <div className="space-y-6"><section aria-labelledby="client-attention-title" className={`${card} ${s.pending_tasks.length ? '' : 'py-4'}`}><div className="flex items-center justify-between gap-3"><h2 className="dashboard-section-title" id="client-attention-title">Needs your attention</h2>{s.pending_tasks.length > 0 && <span className="text-xs font-semibold text-amber-300">{s.pending_tasks.length} pending</span>}</div>{s.pending_tasks.length ? <div className="mt-4 grid gap-3 lg:grid-cols-2">{s.pending_tasks.map((task) => <article className="flex min-w-0 items-center justify-between gap-4 rounded-xl border border-amber-400/20 bg-amber-400/[0.06] p-4" key={task.id}><div className="min-w-0"><p className="truncate text-xs font-semibold text-blue-300">{task.project_name}</p><h3 className="mt-1 text-sm font-semibold text-slate-100">{task.title}</h3></div><Link className="shrink-0 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-blue-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400" href={task.href}>{task.action_label}</Link></article>)}</div> : <p className="mt-2 text-sm text-slate-400">You&apos;re all caught up.</p>}</section><div className="grid gap-3 sm:grid-cols-3">{[['Joined Projects', s.joined, 'text-blue-300'], ['Active Projects', s.active, 'text-emerald-300'], ['Unread Notifications', s.unread, 'text-amber-300']].map(([label, value, color]) => <article key={label} aria-label={String(label)} className={`${card} p-4`}><div className="flex items-center justify-between gap-3"><p className="text-sm font-semibold text-slate-300">{label}</p><span className={`text-2xl font-bold ${color}`}>{value}</span></div></article>)}</div><div className="grid min-w-0 items-start gap-4 xl:grid-cols-[1.35fr_1fr]"><section className={`${card} p-5`} aria-labelledby="recent-client-projects"><div className="flex items-center justify-between gap-3"><h2 className="dashboard-section-title" id="recent-client-projects">Recent Projects</h2><Link className="dashboard-inline-action" href={root + '/projects'}>View all</Link></div><div className="mt-4 grid gap-3">{s.recent_projects.length ? s.recent_projects.map((project) => <ProjectCard key={project.id} project={project} />) : <p className="rounded-xl border border-dashed border-white/[0.12] p-5 text-sm text-slate-500">No joined projects yet.</p>}</div></section><section className={`${card} p-5`} aria-labelledby="recent-client-notifications"><div className="flex items-center justify-between gap-3"><h2 className="dashboard-section-title" id="recent-client-notifications">Recent Activity</h2><Link className="dashboard-inline-action" href={root + '/notifications'}>View all</Link></div><div className="mt-4 divide-y divide-white/[0.08]">{s.recent_notifications.length ? s.recent_notifications.map((notification) => <article className={`flex gap-3 py-3 first:pt-0 ${notification.is_read ? '' : 'rounded-lg bg-blue-500/[0.04] px-2'}`} key={notification.id}><span className="dashboard-record-icon shrink-0 text-blue-300"><svg aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24"><path d="M7 3.5h7l3.5 3.5v13.5H7zM14 3.5V8h3.5M9.5 12h5M9.5 15.5h5" /></svg></span><div className="min-w-0"><strong className="block break-words text-sm text-slate-100">{notification.title}</strong><p className="mt-1 text-xs text-slate-500">{notification.project_name ? `${notification.project_name} · ` : ''}{activityDate(notification.created_at)}</p><p className="mt-1 break-words text-sm leading-5 text-slate-400">{notification.message}</p></div></article>) : <p className="rounded-xl border border-dashed border-white/[0.12] p-5 text-sm text-slate-500">No recent activity.</p>}</div></section></div></div>}</Resource></section>;
}

export default withWorkspaceAccess(Overview);
