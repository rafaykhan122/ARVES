'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createProjectRefresh } from './workspace-refresh';
import ProjectForm from './project-form';
import { ApiError, clearSessionAccessToken, dashboardApi } from './api';
import type { Project, ProjectStatus } from './dashboard-types';
import { useCollaborationPolling } from '@/lib/use-collaboration-polling';

function statusLabel(status: ProjectStatus) { return status === 'on_hold' ? 'On hold' : status.charAt(0).toUpperCase() + status.slice(1); }
function formatDate(value: string) { const date = new Date(value); return Number.isNaN(date.getTime()) ? 'Date unavailable' : new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(date); }
function isAuthError(error: unknown) { return error instanceof ApiError && (error.status === 401 || error.status === 403); }
function statusClasses(status: ProjectStatus) { return status === 'completed' ? 'border-emerald-400/20 bg-emerald-400/10 text-emerald-300' : status === 'on_hold' ? 'border-amber-400/20 bg-amber-400/10 text-amber-300' : 'border-blue-400/20 bg-blue-400/10 text-blue-300'; }
function projectsEqual(left: Project[], right: Project[]) { return left.length === right.length && left.every((project, index) => { const next = right[index]; return next?.id === project.id && next.name === project.name && next.description === project.description && next.status === project.status && next.created_at === project.created_at && next.updated_at === project.updated_at; }); }

type IconName = 'folder' | 'search' | 'filter' | 'calendar' | 'pencil' | 'trash' | 'close';
function Icon({ name }: { name: IconName }) {
  const paths = {
    folder: <><path d="M3.5 6.5h6l2 2h9v9.5a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2v-9.5a2 2 0 0 1 2-2Z" /><path d="M2.5 9h18" /></>,
    search: <><circle cx="10.8" cy="10.8" r="6.2" /><path d="m16 16 4.5 4.5" /></>,
    filter: <><path d="M4 6h16M7 12h10M10 18h4" /></>,
    calendar: <><rect height="16" rx="2" width="17" x="3.5" y="4.5" /><path d="M7 3v3M17 3v3M3.5 9h17" /></>,
    pencil: <><path d="m4 20 4.5-1 10-10-3.5-3.5-10 10zM13 6.5 16.5 10" /></>,
    trash: <><path d="M4 7h16M10 3h4l1 4H9l1-4ZM7 7l1 13h8l1-13" /><path d="M10 11v5M14 11v5" /></>,
    close: <><path d="m7 7 10 10M17 7 7 17" /></>,
  };
  return <svg aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24">{paths[name]}</svg>;
}

export default function ProjectsWorkspace({ createOnly = false }: { createOnly?: boolean }) {
  const router = useRouter();
  const [projects, setProjects] = useState<Project[]>([]);
  const [selected, setSelected] = useState<Project | null>(null);
  const [editing, setEditing] = useState(false);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(!createOnly);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [deletingId, setDeletingId] = useState('');
  const loadProjects = useMemo(() => createProjectRefresh(
    () => dashboardApi<Project[]>('/api/projects/'),
    (owned, background) => {
      setProjects((current) => projectsEqual(current, owned) ? current : owned);
      setError('');
      setLoading(false);
      if (background) return;
      const url = new URL(window.location.href);
      const editId = url.searchParams.get('edit');
      if (editId) {
        const target = owned.find(project => project.id === editId);
        if (target) { setSelected(target); setEditing(true); }
        else setActionError('Project unavailable for editing.');
        url.searchParams.delete('edit');
        window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
      }
    },
    (requestError, background) => {
      if (isAuthError(requestError)) { clearSessionAccessToken(); router.replace('/login'); }
      else if (!background) setError('Projects could not be loaded.');
      if (!background) setLoading(false);
    },
  ), [router]);

  useEffect(() => {
    if (createOnly) return;
    const timer = window.setTimeout(() => { void loadProjects(); }, 0);
    return () => window.clearTimeout(timer);
  }, [createOnly, loadProjects]);
  useCollaborationPolling(() => loadProjects('poll'), { enabled: !createOnly, dependencyKey: String(createOnly), intervalMs: 8000 });

  async function saveProject(value: { name: string; description: string | null; status: ProjectStatus }) {
    setActionError('');
    setSuccessMessage('');
    await dashboardApi<Project>(selected ? `/api/projects/${selected.id}` : '/api/projects/', { method: selected ? 'PUT' : 'POST', body: value });
    if (createOnly) setSuccessMessage('Project created successfully. You can create another project below.');
    else { setSelected(null); setEditing(false); await loadProjects('mutation'); }
  }

  async function deleteProject(project: Project) {
    if (!window.confirm(`Delete project "${project.name}"? This action cannot be undone.`)) return;
    setActionError('');
    setDeletingId(project.id);
    try { await dashboardApi(`/api/projects/${project.id}`, { method: 'DELETE' }); await loadProjects('mutation'); }
    catch (requestError) { if (isAuthError(requestError)) { clearSessionAccessToken(); router.replace('/login'); } else setActionError('This project could not be deleted. Please try again.'); }
    finally { setDeletingId(''); }
  }

  const visible = useMemo(() => projects.filter((project) => {
    const search = query.trim().toLowerCase();
    return (!search || `${project.name} ${project.description || ''}`.toLowerCase().includes(search)) && (!statusFilter || project.status === statusFilter);
  }), [projects, query, statusFilter]);
  const hasFilter = Boolean(query.trim() || statusFilter);
  const resultCount = hasFilter ? `${visible.length} of ${projects.length} projects shown` : `${projects.length} ${projects.length === 1 ? 'project' : 'projects'} in your workspace`;

  if (createOnly) return <div className="mx-auto max-w-2xl"><h1 className="dashboard-page-title">Create New Project</h1>{successMessage && <p className="mt-5 rounded-xl border border-emerald-400/20 bg-emerald-400/[0.08] p-4 text-sm text-emerald-300" role="status">{successMessage}</p>}<div className="mt-7 rounded-xl border border-white/[0.08] bg-white/[0.045] p-5 shadow-sm sm:p-6"><ProjectForm submitLabel="Create project" onCancel={() => router.push('/dashboard/projects')} onSubmit={saveProject} /></div><button className="mt-4 text-sm font-semibold text-blue-300 hover:text-blue-200" onClick={() => router.push('/dashboard/projects')} type="button">View all projects →</button></div>;

  return <div className="projects-page">
    <div><h1 className="dashboard-page-title">My Projects</h1><p className="mt-2 text-sm text-slate-500">{resultCount}</p></div>
    <div className="mt-6 flex flex-col gap-3 sm:flex-row"><label className="relative min-w-0 flex-1"><span className="sr-only">Search projects</span><Icon name="search" /><input aria-label="Search projects" className="h-11 w-full rounded-lg border pl-10 pr-3.5 text-sm outline-none" onChange={(event) => setQuery(event.target.value)} placeholder="Search projects" value={query} /></label><label className="relative sm:w-48"><span className="sr-only">Filter projects by status</span><span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"><Icon name="filter" /></span><select aria-label="Filter projects by status" className="h-11 w-full appearance-none rounded-lg border pl-10 pr-3.5 text-sm outline-none" onChange={(event) => setStatusFilter(event.target.value)} value={statusFilter}><option value="">All statuses</option><option value="active">Active</option><option value="completed">Completed</option><option value="on_hold">On hold</option></select></label></div>
    {actionError && <p className="mt-4 rounded-lg border border-red-400/20 bg-red-400/[0.08] p-3 text-sm text-red-300" role="alert">{actionError}</p>}
    {loading && <div className="mt-5 grid gap-3 lg:grid-cols-2"><div className="h-32 animate-pulse rounded-xl bg-white/[0.06]" /><div className="h-32 animate-pulse rounded-xl bg-white/[0.06]" /></div>}
    {!loading && error && <div className="mt-5 rounded-xl border border-red-400/20 bg-red-400/[0.08] p-4 text-sm text-red-300" role="alert">{error}<button className="ml-3 font-semibold underline" onClick={() => void loadProjects()} type="button">Try again</button></div>}
    {!loading && !error && !visible.length && <div className="mt-5 rounded-xl border border-dashed border-white/[0.12] p-8 text-center text-sm text-slate-500">{hasFilter ? 'No matching projects yet.' : 'No projects yet. Create your first project from the sidebar to get started.'}</div>}
    {!loading && visible.length > 0 && <div className="mt-5 grid min-w-0 items-stretch gap-3 lg:grid-cols-2">{visible.map((project) => <article className="flex min-w-0 h-full flex-col rounded-xl border border-white/[0.08] bg-white/[0.045] p-4 shadow-sm transition hover:border-blue-400/25" key={project.id}><div className="flex min-w-0 items-start justify-between gap-3"><div className="min-w-0"><h2 className="flex min-w-0 items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100" title={project.name}><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-500/10 text-blue-300"><Icon name="folder" /></span><span className="truncate">{project.name}</span></h2><p className="mt-1.5 line-clamp-2 break-words text-sm leading-5 text-slate-600 dark:text-slate-400">{project.description || 'No description added yet.'}</p></div><span className={`shrink-0 rounded-full border px-2 py-1 text-[10px] font-semibold uppercase tracking-wide ${statusClasses(project.status)}`}>{statusLabel(project.status)}</span></div><div className="mt-auto flex items-center justify-between gap-3 border-t border-white/[0.08] pt-3"><p className="flex min-w-0 items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400"><Icon name="calendar" />Created {formatDate(project.created_at)}</p><div className="flex shrink-0 items-center gap-1"><button aria-label={`Open ${project.name}`} className="rounded-md px-2 py-1.5 text-xs font-semibold text-blue-300 hover:bg-blue-400/10 hover:text-blue-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-400" onClick={() => router.push(`/dashboard/projects/${project.id}`)} title="Open project" type="button">Open Project</button><button aria-label={`Edit ${project.name}`} className="rounded-md p-1.5 text-slate-500 hover:bg-white/[0.06] hover:text-slate-900 dark:hover:text-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-400" onClick={() => { setSelected(project); setEditing(true); }} title="Edit project" type="button"><Icon name="pencil" /></button><button aria-label={`Delete ${project.name}`} className="rounded-md p-1.5 text-slate-500 hover:bg-red-400/10 hover:text-red-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-red-400 disabled:cursor-not-allowed disabled:opacity-50" disabled={deletingId === project.id} onClick={() => void deleteProject(project)} title="Delete project" type="button"><Icon name="trash" /></button></div></div></article>)}</div>}
    {selected && editing && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"><section aria-modal="true" className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-white/[0.1] bg-[#0b1729] p-5 shadow-2xl sm:p-6" role="dialog"><div className="flex items-start justify-between gap-4"><div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-[0.14em] text-blue-300">Edit project</p><h2 className="mt-2 break-words text-xl font-bold text-white">{selected.name}</h2></div><button aria-label="Close edit project dialog" className="rounded-lg p-2 text-slate-400 hover:bg-white/[0.06] focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-400" onClick={() => { setSelected(null); setEditing(false); }} title="Close" type="button"><Icon name="close" /></button></div><div className="mt-6"><ProjectForm initial={selected} submitLabel="Save changes" onCancel={() => { setSelected(null); setEditing(false); }} onSubmit={saveProject} /></div></section></div>}
  </div>;
}
