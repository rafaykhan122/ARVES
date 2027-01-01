'use client';
import { projectRequirements } from './project-requirements';

import { useCallback, useEffect, useRef, useState } from 'react';
import { readSummary, retainEqual, type Summary } from './workspace-refresh';
import { dashboardApi } from './api';
import { useCollaborationPolling } from '@/lib/use-collaboration-polling';
import type { Project } from './dashboard-types';

type IconName = 'file' | 'mail' | 'users' | 'check' | 'clock' | 'userPlus' | 'arrow' | 'document' | 'calendar';
function Icon({ name }: { name: IconName }) { const paths = { file: <><path d="M6 3.5h8l4 4v13H6zM14 3.5v4h4" /><path d="M9 12h6M9 16h5" /></>, mail: <><rect height="14" rx="2" width="18" x="3" y="5" /><path d="m4 7 8 6 8-6" /></>, users: <><circle cx="9" cy="8" r="3" /><path d="M2.5 20c.5-3.5 2.5-5.5 6.5-5.5s6 2 6.5 5.5M17 11a3 3 0 0 1 4.5 2.5M17 15c2.5.2 4 1.8 4.5 4" /></>, check: <><circle cx="12" cy="12" r="8.5" /><path d="m8 12 2.5 2.5L16 9" /></>, clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3 2" /></>, userPlus: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.5-3.5 2.5-5.5 6.5-5.5s6 2 6.5 5.5M18 8v6M15 11h6" /></>, arrow: <path d="M5 12h14m-6-6 6 6-6 6" />, document: <><path d="M6 3.5h8l4 4v13H6zM14 3.5v4h4" /><path d="M9 12h6M9 16h4" /></>, calendar: <><rect height="16" rx="2" width="17" x="3.5" y="4.5" /><path d="M7 3v3M17 3v3M3.5 9h17" /></> }; return <svg aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24">{paths[name]}</svg>; }
function formatDate(value: string) { return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(value)); }

type OverviewProps = { project: Project; onManage: () => void };

export default function ProjectOverview(props: OverviewProps) {
  return <ProjectSummary key={props.project.id} {...props} />;
}

function ProjectSummary({ project, onManage }: OverviewProps) {
  const [summary, setSummary] = useState<Summary>({});
  const inFlight = useRef(false);
  const load = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const next = await readSummary(project.id, dashboardApi, () => projectRequirements(project.id));
      setSummary(current => retainEqual(current, next));
    } finally {
      inFlight.current = false;
    }
  }, [project.id]);
  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);
  useCollaborationPolling(load, { dependencyKey: project.id, intervalMs: 8000 });
  const error = summary.unavailable?.length ? 'Unavailable: ' + summary.unavailable.join(', ') + '.' : '';
  const invitations = summary.invitations ?? [];
  const total = summary.submissions?.total;
  const reviewedSubmissions = summary.submissions?.reviewed ?? '--';
  const openClarifications = summary.open ?? '--';
  const pendingInvitations = summary.pendingInvitations ?? 0;
  const clientJoined = summary.members?.joined;
  const latestInvitation = invitations[0];
  let invitationDetail = summary.invitations ? 'No client invited' : 'Invitation status unavailable'; let invitationState: 'complete' | 'pending' | 'inactive' = 'inactive'; if (latestInvitation) { if (latestInvitation.status === 'accepted') { invitationDetail = 'Invitation accepted'; invitationState = 'complete'; } else if (latestInvitation.revoked_at || latestInvitation.status === 'revoked') invitationDetail = 'Invitation revoked'; else if (summary.latestExpired || latestInvitation.status === 'expired') invitationDetail = 'Invitation expired'; else if (latestInvitation.delivery_status !== 'accepted') invitationDetail = 'Invitation delivery failed'; else { invitationDetail = 'Email submission accepted'; invitationState = 'complete'; if (latestInvitation.status === 'pending') invitationState = 'pending'; } }
  const collaboration = clientJoined === undefined ? 'Membership unavailable' : clientJoined ? 'Client joined' : pendingInvitations > 0 && latestInvitation?.delivery_status === 'accepted' ? 'Invitation pending' : invitationDetail;
  const milestone = (state: 'complete' | 'pending' | 'inactive', label: string, detail: string, icon: IconName) => <div className="flex items-start gap-3"><span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${state === 'complete' ? 'bg-emerald-500/10 text-emerald-300' : state === 'pending' ? 'bg-amber-500/10 text-amber-300' : 'bg-white/[0.06] text-slate-500'}`}><Icon name={icon} /></span><div><p className="text-sm font-semibold text-slate-100">{label}</p><p className="mt-1 text-xs text-slate-500">{detail}</p></div></div>;
  const metrics = [{ label: 'Requirements', value: summary.requirements ?? '--', icon: 'file' as const, color: 'text-violet-300 bg-violet-500/10' }, { label: 'Client Submissions', value: total ?? '--', icon: 'document' as const, color: 'text-cyan-300 bg-cyan-500/10' }, { label: 'Open Clarifications', value: openClarifications, icon: 'clock' as const, color: 'text-amber-300 bg-amber-500/10' }, { label: 'Project Members', value: summary.members?.active ?? '--', icon: 'users' as const, color: 'text-blue-300 bg-blue-500/10' }];
  return <div className="project-overview mt-6 space-y-6">{error && <p className="rounded-lg border border-amber-400/20 bg-amber-400/[0.08] p-3 text-sm text-amber-200" role="status">{error}</p>}<div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{metrics.map((metric) => <article className="rounded-xl border border-white/[0.08] bg-white/[0.045] p-4" key={metric.label}><span className={`flex h-9 w-9 items-center justify-center rounded-lg ${metric.color}`}><Icon name={metric.icon} /></span><p className="mt-3 text-2xl font-bold text-slate-100">{metric.value}</p><p className="mt-1 text-sm text-slate-400">{metric.label}</p></article>)}</div><section className="rounded-xl border border-white/[0.08] bg-white/[0.045] p-5"><h2 className="flex items-center gap-2 text-base font-semibold text-slate-100"><Icon name="document" />Project Description</h2><p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-300">{project.description || 'No project description added yet.'}</p><div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 border-t border-white/[0.08] pt-4 text-xs text-slate-400"><span className="inline-flex items-center gap-1.5"><Icon name="calendar" />Created {formatDate(project.created_at)}</span><span className="inline-flex items-center gap-1.5"><Icon name="calendar" />Last updated {formatDate(project.updated_at)}</span></div></section><section className="rounded-xl border border-white/[0.08] bg-white/[0.045] p-5"><h2 className="text-base font-semibold text-slate-100">Project Progress</h2><p className="mt-1 text-xs text-slate-500">Actual project and collaboration milestones.</p><div className="mt-5 grid gap-5 md:grid-cols-2 xl:grid-cols-4">{milestone('complete', 'Project created', formatDate(project.created_at), 'check')}{milestone(total ? 'complete' : 'inactive', 'Client intake', total ? `${total} submitted intake${total === 1 ? '' : 's'}` : total === undefined ? 'Intake unavailable' : 'No submitted intake yet', 'document')}{milestone(invitationState, 'Client invitation sent', invitationDetail, latestInvitation ? 'mail' : 'clock')}{milestone(clientJoined ? 'complete' : latestInvitation ? 'pending' : 'inactive', 'Client joined project', clientJoined === undefined ? 'Membership unavailable' : clientJoined ? 'Active Client membership exists' : pendingInvitations > 0 && latestInvitation?.delivery_status === 'accepted' ? 'Awaiting invitation acceptance' : 'No active Client membership', clientJoined ? 'check' : 'userPlus')}</div><div className="mt-5 border-t border-white/[0.08] pt-4 text-xs text-slate-400">Review progress: <span className="font-semibold text-slate-200">{reviewedSubmissions} reviewed</span> of {total ?? '--'} submitted · <span className="font-semibold text-amber-300">{openClarifications} open clarification{openClarifications === 1 ? '' : 's'}</span></div></section><section className="rounded-xl border border-white/[0.08] bg-white/[0.045] p-5"><div className="flex flex-wrap items-start justify-between gap-4"><div><h2 className="text-base font-semibold text-slate-100">Client Collaboration</h2><p className="mt-1 text-xs text-slate-400">{collaboration} · {summary.invitations ? pendingInvitations : '--'} pending invitation{pendingInvitations === 1 ? '' : 's'}</p></div><button className="inline-flex items-center gap-2 rounded-lg border border-blue-400/20 px-3 py-2 text-xs font-semibold text-blue-300 hover:bg-blue-500/10" onClick={onManage} type="button">Manage <Icon name="arrow" /></button></div></section></div>;
}
