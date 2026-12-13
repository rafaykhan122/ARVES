'use client';
import Link from 'next/link';
import { Resource, root, card, ProjectCard, type Project } from './resources';
type Summary = {
  joined: number;
  active: number;
  unread: number;
  recent_projects: Project[];
  recent_notifications: { id: string; title: string; message: string }[];
};
export default function Overview() {
  return (
    <section aria-label="Client workspace overview" className="w-full min-w-0 pb-8">
      <Resource<{
        full_name: string;
        email: string;
      }> path="/api/client/workspace">
        {(u) => (
          <header className="mb-8 flex flex-col justify-between gap-4 lg:flex-row lg:items-end"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-300">Client workspace</p><h1 className="dashboard-page-title mt-2">Client workspace</h1><p className="mt-2 text-base font-semibold text-slate-200">Welcome back, {u.full_name.split(' ')[0]}.</p><p className="dashboard-section-description mt-1 max-w-2xl">Review your authorized projects, follow requirements progress, and stay current with workspace activity.</p><p className="mt-2 text-xs text-slate-500">Signed in as {u.full_name} ({u.email}).</p></div></header>
        )}
      </Resource>
      <Resource<Summary> path="/api/client/summary">
        {(s) => (
          <div className="space-y-8">
            <div className="grid gap-4 sm:grid-cols-3">
              {[['Joined Projects', s.joined, 'Authorized project memberships', 'text-blue-300'], ['Active Projects', s.active, 'Projects currently in progress', 'text-emerald-300'], ['Unread Notifications', s.unread, 'Updates waiting for review', 'text-amber-300']].map(([label, value, description, color]) => <article key={label} aria-label={String(label)} className={`${card} group transition hover:-translate-y-0.5 hover:border-blue-400/30`}><div className="flex items-start justify-between gap-3"><span className={`flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 ${color}`}><svg aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="3" /><path d="M8 12h8M12 8v8" /></svg></span><strong className="text-3xl text-slate-100">{value}</strong></div><p className="mt-5 text-sm font-semibold text-slate-200">{label}</p><p className="mt-1 text-xs text-slate-500">{description}</p></article>)}
            </div>
            <section aria-labelledby="client-quick-actions"><div className="mb-4"><h2 className="dashboard-section-title" id="client-quick-actions">Quick Actions</h2><p className="dashboard-section-description mt-1">Jump into your next workspace task.</p></div><div className="grid gap-4 sm:grid-cols-3"><Link className="dashboard-quick-action" href={root + '/projects'}><span className="text-blue-300"><svg aria-hidden="true" className="h-8 w-8" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24"><path d="M4 7.5h16M5.5 4h13l1.5 3.5v12.5H4V7.5L5.5 4Z" /><path d="M8 11h8M8 15h5" /></svg></span><span><strong>My Projects</strong><small>Review authorized workspaces</small></span></Link><Link className="dashboard-quick-action" href={root + '/notifications'}><span className="text-blue-300"><svg aria-hidden="true" className="h-8 w-8" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24"><path d="M18 9.5a6 6 0 0 0-12 0c0 6-2.5 6.5-2.5 8h17c0-1.5-2.5-2-2.5-8Z" /><path d="M10 21h4" /></svg></span><span><strong>Notifications</strong><small>See recent workspace activity</small></span></Link><Link className="dashboard-quick-action" href={root + '/profile'}><span className="text-blue-300"><svg aria-hidden="true" className="h-8 w-8" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.5" /><path d="M5 20c.8-3.3 3.1-5 7-5s6.2 1.7 7 5" /></svg></span><span><strong>Profile & Account</strong><small>Manage your account settings</small></span></Link></div>
            </section>
            <div className="grid min-w-0 gap-4 xl:grid-cols-[1.35fr_1fr]"><section className={card} aria-labelledby="recent-client-projects"><div className="flex items-center justify-between gap-3"><div><h2 className="dashboard-section-title" id="recent-client-projects">Recent Projects</h2><p className="dashboard-section-description mt-1">Your latest authorized project activity.</p></div><Link className="dashboard-inline-action" href={root + '/projects'}>View all</Link></div><div className="mt-5 grid gap-4">{s.recent_projects.length ? s.recent_projects.map((p) => <ProjectCard key={p.id} project={p} />) : <p className="rounded-xl border border-dashed border-white/[0.12] p-6 text-sm text-slate-500">No joined projects yet.</p>}</div>
            </section>
            <section className={card} aria-labelledby="recent-client-notifications"><div className="flex items-center justify-between gap-3"><div><h2 className="dashboard-section-title" id="recent-client-notifications">Recent Activity</h2><p className="dashboard-section-description mt-1">Notifications from your authorized workspace.</p></div><Link className="dashboard-inline-action" href={root + '/notifications'}>View all</Link></div><div className="mt-5 divide-y divide-white/[0.08]">{s.recent_notifications.length ? s.recent_notifications.map((n) => <article key={n.id} className="flex gap-3 py-4 first:pt-0"><span className="dashboard-record-icon shrink-0 text-blue-300"><svg aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24"><path d="M7 3.5h7l3.5 3.5v13.5H7zM14 3.5V8h3.5M9.5 12h5M9.5 15.5h5" /></svg></span><div className="min-w-0"><strong className="block break-words text-sm text-slate-100">{n.title}</strong><p className="mt-1 break-words text-sm leading-5 text-slate-400">{n.message}</p></div></article>) : <p className="rounded-xl border border-dashed border-white/[0.12] p-6 text-sm text-slate-500">No notifications yet.</p>}</div>
            </section>
            </div>
          </div>
        )}
      </Resource>
    </section>
  );
}
