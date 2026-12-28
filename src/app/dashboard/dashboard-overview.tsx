'use client';

import type { ReactNode } from 'react';

type Project = { id: string; name: string; description: string | null; status: string; created_at: string; updated_at: string };
type Progress = Project & { total_requirements: number; approved_requirements: number; under_review_requirements: number; draft_requirements: number; approval_progress: number };
type Requirement = { id: string; project_id: string; project_name: string; requirement_code: string; title: string; status: string; updated_at: string };
type Notification = { id: string; title: string; message: string; type: string; is_read: boolean; created_at: string };
type Summary = { total_projects: number; projects_by_status: Record<string, number>; total_requirements: number; requirements_by_type: Record<string, number>; requirements_by_status: Record<string, number>; requirements_by_priority: Record<string, number>; unread_notifications: number; recent_projects: Project[]; project_progress: Progress[]; recent_requirements: Requirement[]; recent_notifications: Notification[] };
type Props = { summary: Summary; onOpenProject: (id: string) => void; onOpenProjects: () => void; onCreateProject: () => void; onAddRequirement: () => void; onOpenRequirements: () => void; onOpenNotifications: () => void };
type IconKind = 'folder' | 'folderPlus' | 'folders' | 'clipboard' | 'filePlus' | 'filePen' | 'activity' | 'clock' | 'check' | 'pause' | 'x' | 'mail' | 'pencil';

const statuses = ['active', 'completed', 'on_hold'];
const types = ['functional', 'non_functional', 'business_rule', 'constraint'];
const typeLabels: Record<string, string> = { functional: 'Functional Requirements', non_functional: 'Non-Functional Requirements', business_rule: 'Business Rules', constraint: 'Constraints' };
const health = ['draft', 'under_review', 'approved', 'rejected'];

function label(value: string) { return value === 'on_hold' ? 'On hold' : value.replaceAll('_', ' ').replace(/\b\w/g, (character) => character.toUpperCase()); }
function date(value: string) { return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(value)); }
function color(value: string) { return value === 'completed' || value === 'approved' ? '#10B981' : value === 'on_hold' ? '#F59E0B' : value === 'rejected' ? '#EF4444' : value === 'under_review' ? '#F59E0B' : '#3B82F6'; }

function Icon({ kind }: { kind: IconKind }) {
  const paths: Record<IconKind, ReactNode> = {
    folder: <><path d="M3.5 6.5h6l2 2h9v9.5a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2v-9.5a2 2 0 0 1 2-2Z" /><path d="M2.5 9h18" /></>,
    folderPlus: <><path d="M3.5 6.5h6l2 2h9v9.5a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2v-9.5a2 2 0 0 1 2-2Z" /><path d="M2.5 9h18M16 12v6M13 15h6" /></>,
    folders: <><path d="M3.5 7h6l2 2h9v8.5a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z" /><path d="M6 5h5l1.5 2M2.5 10h18" /></>,
    clipboard: <><rect height="16" rx="2" width="15" x="4.5" y="4.5" /><path d="M9 4.5v-1h6v1M8 10h8M8 14h6" /></>,
    filePlus: <><path d="M6 3.5h8l4 4v13H6zM14 3.5v4h4" /><path d="M12 11v6M9 14h6" /></>,
    filePen: <><path d="M6 3.5h8l4 4v13H6zM14 3.5v4h4" /><path d="m9 16 5-5 2 2-5 5-3 1z" /></>,
    activity: <><path d="M3 12h4l2-6 4 12 2-6h6" /></>,
    clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3 2" /></>,
    check: <><circle cx="12" cy="12" r="8.5" /><path d="m8 12 2.5 2.5L16 9" /></>,
    pause: <><circle cx="12" cy="12" r="8.5" /><path d="M10 9v6M14 9v6" /></>,
    x: <><circle cx="12" cy="12" r="8.5" /><path d="m9 9 6 6M15 9l-6 6" /></>,
    mail: <><rect height="14" rx="2" width="18" x="3" y="5" /><path d="m4 7 8 6 8-6" /></>,
    pencil: <><path d="m4 20 4.5-1 10-10-3.5-3.5-10 10zM13 6.5 16.5 10" /></>,
  };
  return <svg aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24">{paths[kind]}</svg>;
}

function activityIcon(type: string): IconKind {
  if (type.includes('created')) return type.includes('requirement') ? 'filePlus' : 'folderPlus';
  if (type.includes('updated')) return type.includes('requirement') ? 'filePen' : 'pencil';
  if (type.includes('invitation')) return 'mail';
  return 'clock';
}

function Card({ title, description, action, children }: { title: string; description?: string; action?: ReactNode; children: ReactNode }) {
  return <article className="flex h-full min-w-0 flex-col rounded-xl border border-white/[0.08] bg-white/[0.045] p-5 shadow-sm"><header><div className="flex min-h-10 flex-wrap items-center justify-between gap-3"><h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">{title}</h2>{action}</div>{description && <p className="mt-1 text-xs text-slate-500">{description}</p>}</header><div className="mt-4 flex-1">{children}</div></article>;
}

function ActionCard({ icon, title, description, onClick }: { icon: IconKind; title: string; description: string; onClick: () => void }) {
  return <button className="dashboard-quick-action" onClick={onClick} type="button"><Icon kind={icon} /><span><strong>{title}</strong><small>{description}</small></span></button>;
}

export default function DashboardOverview({ summary, onOpenProject, onOpenProjects, onCreateProject, onAddRequirement, onOpenRequirements, onOpenNotifications }: Props) {
  const reqTotal = summary.total_requirements;
  const active = summary.projects_by_status.active || 0;
  const completed = summary.projects_by_status.completed || 0;
  const activePct = summary.total_projects ? active / summary.total_projects * 100 : 0;
  const completedPct = summary.total_projects ? completed / summary.total_projects * 100 : 0;
  const approval = reqTotal ? (summary.requirements_by_status.approved || 0) / reqTotal * 100 : null;
  const healthMeta: { status: string; icon: IconKind }[] = [{ status: 'draft', icon: 'filePen' }, { status: 'under_review', icon: 'clock' }, { status: 'approved', icon: 'check' }, { status: 'rejected', icon: 'x' }];
  return <section aria-label="Dashboard overview" className="dashboard-overview w-full min-w-0 pb-8 pt-5">
    <section aria-labelledby="quick-actions-heading"><div className="mb-4"><h2 className="dashboard-section-title" id="quick-actions-heading">Quick Actions</h2><p className="dashboard-section-description mt-1">Jump into your next task.</p></div><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><ActionCard description="Start a new project" icon="folderPlus" onClick={onCreateProject} title="Create New Project" /><ActionCard description="Manage existing projects" icon="folders" onClick={onOpenProjects} title="My Projects" /><ActionCard description="Capture a requirement" icon="filePlus" onClick={onAddRequirement} title="Add Requirement" /><ActionCard description="Explore your requirements" icon="clipboard" onClick={onOpenRequirements} title="View Requirements" /></div></section>
    <div className="mt-6 grid items-stretch gap-4 lg:grid-cols-3">
      <Card description="Project distribution by status." title="Project Status"><div className="flex flex-col items-center"><div aria-label={`${summary.total_projects} total projects`} className="relative h-28 w-28 rounded-full" role="img" style={{ background: `conic-gradient(${color('active')} 0 ${activePct}%,${color('completed')} ${activePct}% ${activePct + completedPct}%,${color('on_hold')} ${activePct + completedPct}% 100%)` }}><div className="absolute inset-4 flex flex-col items-center justify-center rounded-full bg-[var(--theme-card)]"><span className="text-xl font-bold text-slate-900 dark:text-slate-100">{summary.total_projects}</span><span className="text-[10px] text-slate-500">Projects</span></div></div><div className="mt-5 grid w-full grid-cols-3 gap-3">{statuses.map((status) => { const count = summary.projects_by_status[status] || 0; const percentage = summary.total_projects ? count / summary.total_projects * 100 : 0; const icon: IconKind = status === 'active' ? 'activity' : status === 'completed' ? 'check' : 'pause'; return <div className="dashboard-status-block" key={status}><div className="dashboard-status-icon" style={{ color: color(status) }}><Icon kind={icon} /></div><strong className="mt-1 block text-lg text-slate-900 dark:text-slate-100">{count}</strong><span className="block text-[10px] text-slate-600 dark:text-slate-400">{label(status)}</span><span className="block text-[10px] text-slate-600 dark:text-slate-400">{percentage.toFixed(1)}%</span></div>; })}</div></div></Card>
      <Card description="Distribution of requirements across your workspace." title="Requirement Analysis"><div className="flex h-full flex-col"><div className="space-y-3">{types.map((type, index) => { const count = summary.requirements_by_type[type] || 0; const fills = ['#3B82F6', '#8B5CF6', '#14B8A6', '#F59E0B']; return <div key={type}><div className="flex justify-between gap-3 text-xs"><span className="text-slate-700 dark:text-slate-300">{typeLabels[type]}</span><strong className="text-slate-900 dark:text-slate-100">{count}</strong></div><div className="mt-1.5 h-2 rounded-full bg-slate-200 dark:bg-slate-800"><div className="h-full rounded-full" style={{ background: fills[index], width: `${reqTotal ? count / reqTotal * 100 : 0}%` }} /></div></div>; })}</div><div className="mt-auto flex items-center justify-between border-t border-white/[0.08] pt-4 text-xs"><span className="font-semibold uppercase tracking-[0.12em] text-slate-600 dark:text-slate-400">Total Requirements</span><strong className="text-xl text-slate-900 dark:text-slate-100">{summary.total_requirements}</strong></div></div></Card>
      <Card description="Requirement review and approval status." title="Requirement Health"><div className="flex h-full flex-col" aria-label="Requirement health distribution" role="img"><div className="flex h-3 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">{health.map((status) => <div key={status} style={{ background: color(status), width: `${reqTotal ? (summary.requirements_by_status[status] || 0) / reqTotal * 100 : 0}%` }} />)}</div><div className="mt-4 grid grid-cols-2 gap-3">{healthMeta.map(({ status, icon }) => <div className="dashboard-health-block" key={status}><span className="flex min-w-0 items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400"><span className="dashboard-health-icon" style={{ color: color(status) }}><Icon kind={icon} /></span><span className="whitespace-nowrap">{label(status)}</span></span><strong className="text-lg text-slate-900 dark:text-slate-100">{summary.requirements_by_status[status] || 0}</strong></div>)}</div><div className="mt-auto flex items-center justify-between border-t border-white/[0.08] pt-3 text-xs"><span className="text-slate-600 dark:text-slate-400">Approval rate</span><strong className="text-slate-900 dark:text-slate-100">{approval === null ? 'Unavailable' : `${approval.toFixed(1)}%`}</strong></div></div></Card>
    </div>
    <div className="mt-6 grid min-w-0 items-stretch gap-4 lg:grid-cols-2">
      <Card action={<button className="dashboard-inline-action" onClick={onOpenProjects} type="button">View all projects</button>} title="Recent Projects"><div className="divide-y divide-slate-200/10">{summary.recent_projects.length ? summary.recent_projects.map((project) => <button className="dashboard-record-row" key={project.id} onClick={() => onOpenProject(project.id)} type="button"><span className="dashboard-record-icon text-blue-300"><Icon kind="folder" /></span><span className="min-w-0 flex-1"><strong className="block break-words text-sm text-slate-900 dark:text-slate-100">{project.name}</strong><small className="mt-1 block break-words text-xs text-slate-600 dark:text-slate-400">{label(project.status)} · Updated {date(project.updated_at)}</small></span><span className="shrink-0 text-xs font-semibold text-blue-300">Open →</span></button>) : <p className="py-5 text-sm text-slate-600 dark:text-slate-400">No projects yet.</p>}</div></Card>
      <Card title="Recent Activity"><div className="divide-y divide-slate-200/10">{summary.recent_notifications.length ? summary.recent_notifications.map((notification) => <button className="dashboard-record-row" key={notification.id} onClick={onOpenNotifications} type="button"><span className="dashboard-record-icon text-blue-300"><Icon kind={activityIcon(notification.type)} /></span><span className="min-w-0"><strong className="block break-words text-sm text-slate-900 dark:text-slate-100">{notification.title}</strong><small className="mt-1 block break-words text-xs text-slate-600 dark:text-slate-400">{notification.message} · {date(notification.created_at)}</small></span></button>) : <p className="py-5 text-sm text-slate-600 dark:text-slate-400">No persisted activity yet.</p>}</div></Card>
    </div>
  </section>;
}
