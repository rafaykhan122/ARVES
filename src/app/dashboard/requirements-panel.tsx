'use client';
import { projectRequirements } from './project-requirements';
import { consumeRequirementIntent } from './requirement-intent';

import { FormEvent, useEffect, useState } from 'react';
import { ApiError, dashboardApi } from './api';
import { useCollaborationPolling } from '@/lib/use-collaboration-polling';

type RequirementType = 'functional' | 'non_functional' | 'business_rule' | 'constraint';
type RequirementPriority = 'low' | 'medium' | 'high' | 'critical';
type RequirementStatus = 'draft' | 'under_review' | 'approved' | 'rejected';

type ProjectOption = {
  id: string;
  name: string;
};

type Requirement = {
  id: string;
  project_id: string;
  requirement_code: string;
  title: string;
  description: string | null;
  requirement_type: RequirementType;
  priority: RequirementPriority;
  status: RequirementStatus;
  created_by: string;
  created_at: string;
  updated_at: string;
};

type RequirementForm = {
  title: string;
  description: string;
  requirement_type: RequirementType;
  priority: RequirementPriority;
  status: RequirementStatus;
};

type RequirementsPanelProps = {
  isOpen: boolean;
  onClose: () => void;
  onAuthFailure: () => void;
  pageMode?: boolean;
  projectId?: string;
  projectName?: string;
};

const emptyRequirementForm: RequirementForm = {
  title: '',
  description: '',
  requirement_type: 'functional',
  priority: 'medium',
  status: 'draft',
};

const requirementsRequest = dashboardApi;

function isAuthError(error: unknown) {
  return error instanceof ApiError && (error.status === 401 || error.status === 403);
}

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date unavailable';
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(date);
}

function labelize(value: string) {
  return value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function badgeClasses(value: string) {
  if (value === 'critical' || value === 'rejected') return 'border-red-400/20 bg-red-400/10 text-red-300';
  if (value === 'high' || value === 'under_review') return 'border-orange-400/20 bg-orange-400/10 text-orange-300';
  if (value === 'approved') return 'border-emerald-400/20 bg-emerald-400/10 text-emerald-300';
  if (value === 'low' || value === 'draft') return 'border-slate-400/20 bg-slate-400/10 text-slate-300';
  return 'border-blue-400/20 bg-blue-400/10 text-blue-300';
}

function MetricIcon({ kind }: { kind: 'total' | 'draft' | 'review' | 'approved' | 'rejected' }) {
  const paths = { total: <><path d="M6 3.5h8l4 4v13H6zM14 3.5v4h4" /><path d="M9 12h6M9 16h5" /></>, draft: <><path d="M6 3.5h8l4 4v13H6zM14 3.5v4h4" /><path d="m9 16 5-5 2 2-5 5-3 1z" /></>, review: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3 2" /></>, approved: <><circle cx="12" cy="12" r="8.5" /><path d="m8 12 2.5 2.5L16 9" /></>, rejected: <><circle cx="12" cy="12" r="8.5" /><path d="m9 9 6 6M15 9l-6 6" /></> };
  return <svg aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24">{paths[kind]}</svg>;
}

export default function RequirementsPanel({ isOpen, onClose, onAuthFailure, pageMode = false, projectId, projectName }: RequirementsPanelProps) {
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState(projectId || '');
  const [requirements, setRequirements] = useState<Requirement[]>([]);
  const [isLoadingProjects, setIsLoadingProjects] = useState(true);
  const [isLoadingRequirements, setIsLoadingRequirements] = useState(true);
  const [error, setError] = useState('');
  const [requirementsError, setRequirementsError] = useState('');
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({ type: '', priority: '', status: '' });
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState<RequirementForm>(emptyRequirementForm);
  const [createError, setCreateError] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [selectedRequirement, setSelectedRequirement] = useState<Requirement | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [isDetailLoading, setIsDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState<RequirementForm>(emptyRequirementForm);
  const [editError, setEditError] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);
  const [deletingRequirementId, setDeletingRequirementId] = useState('');

  useEffect(() => {
    if (!isOpen) return;

    if (projectId) {
      // Context is supplied by the workspace route; synchronize the panel to that project.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSelectedProjectId(projectId);
      setProjects([{ id: projectId, name: projectName || 'Current project' }]);
      setIsLoadingProjects(false);
      return;
    }

    let cancelled = false;
    requirementsRequest<ProjectOption[]>('/api/projects/')
      .then((response) => {
        if (cancelled) return;
        setProjects(response);
        if (response.length > 0) setSelectedProjectId(response[0].id);
        else setIsLoadingRequirements(false);
        if (pageMode && consumeRequirementIntent(new URL(window.location.href), response, window.history)) {
          setCreateError('');
          setIsCreateOpen(true);
        }
      })
      .catch((requestError: unknown) => {
        if (cancelled) return;
        if (isAuthError(requestError)) onAuthFailure();
        else setError('We could not load your projects. Please try again.');
      })
      .finally(() => {
        if (!cancelled) setIsLoadingProjects(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, onAuthFailure, pageMode, projectId, projectName]);

  useEffect(() => {
    if (!isOpen || !selectedProjectId) return;

    let cancelled = false;
    const params = new URLSearchParams();
    if (filters.type) params.set('requirement_type', filters.type);
    if (filters.priority) params.set('priority', filters.priority);
    if (filters.status) params.set('status', filters.status);
    params.set('page_size', '100');

    projectRequirements<Requirement>(selectedProjectId, params)
      .then((response) => {
        if (!cancelled) setRequirements(response);
      })
      .catch((requestError: unknown) => {
        if (cancelled) return;
        if (isAuthError(requestError)) onAuthFailure();
        else setRequirementsError('We could not load the requirements for this project.');
      })
      .finally(() => {
        if (!cancelled) setIsLoadingRequirements(false);
      });

    return () => {
      cancelled = true;
    };
  }, [filters, isOpen, onAuthFailure, selectedProjectId]);

  function refreshRequirements() {
    setIsLoadingRequirements(true);
    setRequirementsError('');
    setFilters((current) => ({ ...current }));
  }

  async function pollRequirements() {
    if (!isOpen || !selectedProjectId) return;
    const params = new URLSearchParams();
    if (filters.type) params.set('requirement_type', filters.type);
    if (filters.priority) params.set('priority', filters.priority);
    if (filters.status) params.set('status', filters.status);
    params.set('page_size', '100');
    try { setRequirements(await projectRequirements<Requirement>(selectedProjectId, params)); }
    catch (requestError) { if (isAuthError(requestError)) onAuthFailure(); }
  }
  useCollaborationPolling(() => pollRequirements(), { enabled: isOpen && Boolean(selectedProjectId), dependencyKey: `${isOpen}:${selectedProjectId}:${filters.type}:${filters.priority}:${filters.status}`, intervalMs: 8000 });

  function resetFilters() {
    setSearch('');
    setFilters({ type: '', priority: '', status: '' });
    setIsLoadingRequirements(true);
  }

  function updateCreateField(field: keyof RequirementForm, value: string) {
    setCreateForm((current) => ({ ...current, [field]: value } as RequirementForm));
    setCreateError('');
  }

  async function handleCreateSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = createForm.title.trim();
    if (!title) {
      setCreateError('Requirement title is required.');
      return;
    }
    if (!selectedProjectId) {
      setCreateError('Select a project before creating a requirement.');
      return;
    }

    setIsCreating(true);
    setCreateError('');
    try {
      await requirementsRequest<Requirement>(`/api/projects/${selectedProjectId}/requirements/`, {
        method: 'POST',
        body: {
          title,
          description: createForm.description.trim() || null,
          requirement_type: createForm.requirement_type,
          priority: createForm.priority,
          status: createForm.status,
        },
      });
      refreshRequirements();
      setCreateForm(emptyRequirementForm);
      setIsCreateOpen(false);
    } catch (requestError) {
      if (isAuthError(requestError)) onAuthFailure();
      else setCreateError(requestError instanceof ApiError ? requestError.message : 'Requirement could not be created.');
    } finally {
      setIsCreating(false);
    }
  }

  async function handleOpenRequirement(requirementId: string) {
    setIsDetailOpen(true);
    setIsDetailLoading(true);
    setSelectedRequirement(null);
    setDetailError('');
    setIsEditing(false);
    try {
      const requirement = await requirementsRequest<Requirement>(`/api/requirements/${requirementId}`);
      setSelectedRequirement(requirement);
      setEditForm({ title: requirement.title, description: requirement.description || '', requirement_type: requirement.requirement_type, priority: requirement.priority, status: requirement.status });
    } catch (requestError) {
      if (isAuthError(requestError)) onAuthFailure();
      else setDetailError(requestError instanceof ApiError && requestError.status === 404 ? 'Requirement not found.' : 'Requirement details could not be loaded.');
    } finally {
      setIsDetailLoading(false);
    }
  }

  async function handleUpdateSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedRequirement) return;
    const title = editForm.title.trim();
    if (!title) {
      setEditError('Requirement title is required.');
      return;
    }

    setIsUpdating(true);
    setEditError('');
    try {
      const updated = await requirementsRequest<Requirement>(`/api/requirements/${selectedRequirement.id}`, {
        method: 'PUT',
        body: { title, description: editForm.description.trim() || null, requirement_type: editForm.requirement_type, priority: editForm.priority, status: editForm.status },
      });
      setSelectedRequirement(updated);
      setEditForm({ title: updated.title, description: updated.description || '', requirement_type: updated.requirement_type, priority: updated.priority, status: updated.status });
      setIsEditing(false);
      refreshRequirements();
    } catch (requestError) {
      if (isAuthError(requestError)) onAuthFailure();
      else setEditError(requestError instanceof ApiError && requestError.status === 404 ? 'Requirement not found.' : requestError instanceof ApiError ? requestError.message : 'Requirement could not be updated.');
    } finally {
      setIsUpdating(false);
    }
  }

  async function handleDelete(requirement: Requirement) {
    if (!window.confirm(`Delete ${requirement.requirement_code}?`)) return;
    setDeletingRequirementId(requirement.id);
    try {
      await requirementsRequest<void>(`/api/requirements/${requirement.id}`, { method: 'DELETE' });
      refreshRequirements();
      setIsDetailOpen(false);
      setSelectedRequirement(null);
    } catch (requestError) {
      if (isAuthError(requestError)) onAuthFailure();
      else setRequirementsError(requestError instanceof ApiError && requestError.status === 404 ? 'Requirement not found.' : 'Requirement could not be deleted.');
    } finally {
      setDeletingRequirementId('');
    }
  }

  if (!isOpen) return null;

  const selectedProject = projects.find((project) => project.id === selectedProjectId);
  const visibleRequirements = requirements.filter((requirement) => {
    const query = search.trim().toLowerCase();
    if (!query) return true;
    return `${requirement.requirement_code} ${requirement.title} ${requirement.description || ''}`.toLowerCase().includes(query);
  });
  const stats = {
    total: visibleRequirements.length,
    draft: visibleRequirements.filter((requirement) => requirement.status === 'draft').length,
    underReview: visibleRequirements.filter((requirement) => requirement.status === 'under_review').length,
    approved: visibleRequirements.filter((requirement) => requirement.status === 'approved').length,
    rejected: visibleRequirements.filter((requirement) => requirement.status === 'rejected').length,
  };

  return (
    <div className={pageMode ? 'min-w-0' : 'fixed inset-0 z-50 flex min-w-0 items-center justify-center overflow-y-auto bg-slate-950/75 p-4 backdrop-blur-sm'}><section aria-labelledby="requirements-panel-title" aria-modal={pageMode ? undefined : true} className={pageMode ? 'w-full min-w-0' : 'max-h-[94vh] w-full min-w-0 max-w-6xl overflow-x-hidden overflow-y-auto rounded-2xl border border-white/[0.1] bg-[#0b1729] p-5 shadow-2xl sm:p-7'} role={pageMode ? undefined : 'dialog'}><div className="flex min-w-0 items-start justify-between gap-4"><div className="min-w-0">{!pageMode && <p className="truncate text-xs font-semibold uppercase tracking-[0.18em] text-blue-300">Structured workspace</p>}{pageMode ? <h1 className="break-words text-2xl font-bold text-slate-900 dark:text-slate-100" id="requirements-panel-title">Requirements</h1> : <h2 className="mt-2 break-words text-2xl font-bold text-slate-900 dark:text-slate-100" id="requirements-panel-title">Requirements Workspace</h2>}{!pageMode && <p className="mt-2 break-words text-sm leading-6 text-slate-400">Capture and organize requirements for a selected project. No automatic validation is performed.</p>}</div>{!pageMode && <button aria-label="Close requirements workspace" className="shrink-0 rounded-lg p-2 text-slate-400 hover:bg-white/[0.06] hover:text-white" onClick={onClose} type="button">×</button>}</div>

      {isLoadingProjects && <div className="mt-8 h-40 animate-pulse rounded-xl bg-white/[0.06]" />}
      {!isLoadingProjects && error && <div className="mt-8 rounded-xl border border-red-400/20 bg-red-400/[0.08] p-4 text-sm text-red-200" role="alert">{error}</div>}
      {!isLoadingProjects && !error && projects.length === 0 && <div className="mt-8 flex min-h-[240px] flex-col items-center justify-center rounded-xl border border-dashed border-white/[0.12] bg-[#07111f]/40 px-6 text-center"><h3 className="text-sm font-semibold text-slate-200">Create a project first</h3><p className="mt-2 max-w-sm text-xs leading-5 text-slate-500">Requirements belong to a project and cannot be created without an owned project.</p></div>}

      {!isLoadingProjects && !error && projects.length > 0 && <><div className="mt-6 flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-white/[0.045] p-3 sm:flex-row sm:items-end sm:justify-between"><div className="min-w-0 flex-1"><label className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500" htmlFor="requirements-project">Project</label><select className="w-full rounded-lg border border-white/[0.1] bg-[#07111f] px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 sm:max-w-md" id="requirements-project" onChange={(event) => { setSelectedProjectId(event.target.value); setRequirements([]); setIsLoadingRequirements(true); setRequirementsError(''); }} value={selectedProjectId}>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></div><button className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-500" onClick={() => { setCreateError(''); setIsCreateOpen(true); }} type="button">Add Requirement</button></div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">{[{ label: 'Total Requirements', value: stats.total, icon: 'total' as const }, { label: 'Draft', value: stats.draft, icon: 'draft' as const }, { label: 'Under Review', value: stats.underReview, icon: 'review' as const }, { label: 'Approved', value: stats.approved, icon: 'approved' as const }, { label: 'Rejected', value: stats.rejected, icon: 'rejected' as const }].map((stat) => <div className="rounded-lg border border-white/[0.08] bg-white/[0.035] p-3" key={stat.label}><span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-500/10 text-blue-300"><MetricIcon kind={stat.icon} /></span><p className="mt-3 text-xs text-slate-500">{stat.label}</p><p className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100">{stat.value}</p></div>)}</div>

        <div className="mt-4 flex min-w-0 flex-col gap-2 lg:flex-row"><input aria-label="Search requirements" className="min-w-0 w-full flex-1 rounded-lg border border-white/[0.1] bg-[#07111f] px-3.5 py-2.5 pl-10 text-sm text-white outline-none placeholder:text-slate-600 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20" onChange={(event) => setSearch(event.target.value)} placeholder="Search code, title, or description" value={search} /><div className="grid w-full min-w-0 grid-cols-1 gap-2 sm:grid-cols-3 lg:w-[530px]"><select aria-label="Filter by type" className="min-w-0 w-full rounded-lg border border-white/[0.1] bg-[#07111f] px-3 py-2.5 text-xs text-white outline-none focus:border-blue-500" onChange={(event) => { setFilters((current) => ({ ...current, type: event.target.value })); setIsLoadingRequirements(true); }} value={filters.type}><option value="">All types</option><option value="functional">Functional</option><option value="non_functional">Non-functional</option><option value="business_rule">Business rule</option><option value="constraint">Constraint</option></select><select aria-label="Filter by priority" className="min-w-0 w-full rounded-lg border border-white/[0.1] bg-[#07111f] px-3 py-2.5 text-xs text-white outline-none focus:border-blue-500" onChange={(event) => { setFilters((current) => ({ ...current, priority: event.target.value })); setIsLoadingRequirements(true); }} value={filters.priority}><option value="">All priorities</option><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="critical">Critical</option></select><select aria-label="Filter by status" className="min-w-0 w-full rounded-lg border border-white/[0.1] bg-[#07111f] px-3 py-2.5 text-xs text-white outline-none focus:border-blue-500" onChange={(event) => { setFilters((current) => ({ ...current, status: event.target.value })); setIsLoadingRequirements(true); }} value={filters.status}><option value="">All statuses</option><option value="draft">Draft</option><option value="under_review">Under review</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select></div>{(search || filters.type || filters.priority || filters.status) && <button className="self-start rounded-lg border border-white/[0.1] px-3 py-2.5 text-xs font-semibold text-slate-400 hover:bg-white/[0.06] hover:text-slate-200 lg:self-auto" onClick={resetFilters} type="button">Reset filters</button>}</div>

        {isLoadingRequirements && <div className="mt-5 space-y-2 animate-pulse"><div className="h-20 rounded-lg bg-white/[0.06]" /><div className="h-20 rounded-lg bg-white/[0.06]" /></div>}{!isLoadingRequirements && requirementsError && <div className="mt-5 rounded-lg border border-red-400/20 bg-red-400/[0.08] p-3 text-sm text-red-200" role="alert">{requirementsError}</div>}{!isLoadingRequirements && !requirementsError && visibleRequirements.length === 0 && <div className="mt-5 flex min-h-[150px] flex-col items-center justify-center rounded-lg border border-dashed border-white/[0.12] bg-[#07111f]/40 px-6 text-center"><h3 className="text-sm font-semibold text-slate-200">{requirements.length || search || filters.type || filters.priority || filters.status ? 'No matching requirements' : 'No requirements yet'}</h3><p className="mt-1 max-w-sm text-xs leading-5 text-slate-500">{requirements.length || search || filters.type || filters.priority || filters.status ? 'Try adjusting your search or filters.' : 'Create the first structured requirement for this project.'}</p>{!requirements.length && !search && !filters.type && !filters.priority && !filters.status && <button className="mt-3 text-xs font-semibold text-blue-300 hover:text-blue-200" onClick={() => setIsCreateOpen(true)} type="button">Create requirement</button>}</div>}{!isLoadingRequirements && !requirementsError && visibleRequirements.length > 0 && <div className="mt-5 space-y-2"><p className="text-xs text-slate-500">Showing {visibleRequirements.length} of {requirements.length} requirements</p>{visibleRequirements.map((requirement) => <article className="rounded-lg border border-white/[0.08] bg-white/[0.035] p-3 transition hover:border-blue-400/30 hover:bg-white/[0.06] sm:p-4" key={requirement.id}><div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between"><button className="min-w-0 flex-1 text-left" onClick={() => handleOpenRequirement(requirement.id)} type="button"><p className="font-mono text-[11px] font-semibold text-blue-300">{requirement.requirement_code}</p><h3 className="mt-1 break-words text-sm font-semibold text-white">{requirement.title}</h3><p className="mt-1 line-clamp-2 break-words text-xs leading-5 text-slate-500">{requirement.description || 'No description added.'}</p></button><div className="flex flex-wrap items-center gap-1.5"><span className={`rounded-full border px-2 py-1 text-[10px] font-semibold uppercase tracking-wide ${badgeClasses(requirement.requirement_type)}`}>{labelize(requirement.requirement_type)}</span><span className={`rounded-full border px-2 py-1 text-[10px] font-semibold uppercase tracking-wide ${badgeClasses(requirement.priority)}`}>{labelize(requirement.priority)}</span><span className={`rounded-full border px-2 py-1 text-[10px] font-semibold uppercase tracking-wide ${badgeClasses(requirement.status)}`}>{labelize(requirement.status)}</span></div></div><div className="mt-3 flex items-center justify-between border-t border-white/[0.07] pt-2"><button className="text-xs font-semibold text-blue-300 hover:text-blue-200" onClick={() => handleOpenRequirement(requirement.id)} type="button">Open requirement →</button><span className="text-[11px] text-slate-600">Updated {formatDate(requirement.updated_at)}</span></div></article>)}</div>}
      </>}

      {isCreateOpen && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"><section aria-labelledby="create-requirement-title" aria-modal="true" className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-white/[0.1] bg-[#0b1729] p-6 shadow-2xl" role="dialog"><div className="flex items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-300">{selectedProject?.name || 'Project'}</p><h3 className="mt-2 text-xl font-bold text-white" id="create-requirement-title">New requirement</h3></div><button aria-label="Close create requirement" className="rounded-lg p-2 text-slate-400 hover:bg-white/[0.06] hover:text-white" onClick={() => setIsCreateOpen(false)} type="button">×</button></div><form className="mt-6 space-y-4" onSubmit={handleCreateSubmit}><div><label className="mb-2 block text-sm font-semibold text-slate-200" htmlFor="requirement-title">Title</label><input autoFocus className="w-full rounded-xl border border-white/[0.1] bg-[#07111f] px-4 py-3 text-sm text-white outline-none placeholder:text-slate-600 focus:border-blue-500" id="requirement-title" maxLength={200} onChange={(event) => updateCreateField('title', event.target.value)} placeholder="Describe the requirement" value={createForm.title} /></div><div><label className="mb-2 block text-sm font-semibold text-slate-200" htmlFor="requirement-description">Description <span className="font-normal text-slate-500">(optional)</span></label><textarea className="min-h-28 w-full resize-y rounded-xl border border-white/[0.1] bg-[#07111f] px-4 py-3 text-sm text-white outline-none placeholder:text-slate-600 focus:border-blue-500" id="requirement-description" maxLength={10000} onChange={(event) => updateCreateField('description', event.target.value)} placeholder="Add context, acceptance notes, or constraints" value={createForm.description} /></div><div className="grid gap-3 sm:grid-cols-3"><label className="text-sm font-semibold text-slate-200">Type<select className="mt-2 w-full rounded-xl border border-white/[0.1] bg-[#07111f] px-3 py-3 text-xs text-white outline-none focus:border-blue-500" onChange={(event) => updateCreateField('requirement_type', event.target.value)} value={createForm.requirement_type}><option value="functional">Functional</option><option value="non_functional">Non-functional</option><option value="business_rule">Business rule</option><option value="constraint">Constraint</option></select></label><label className="text-sm font-semibold text-slate-200">Priority<select className="mt-2 w-full rounded-xl border border-white/[0.1] bg-[#07111f] px-3 py-3 text-xs text-white outline-none focus:border-blue-500" onChange={(event) => updateCreateField('priority', event.target.value)} value={createForm.priority}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="critical">Critical</option></select></label><label className="text-sm font-semibold text-slate-200">Status<select className="mt-2 w-full rounded-xl border border-white/[0.1] bg-[#07111f] px-3 py-3 text-xs text-white outline-none focus:border-blue-500" onChange={(event) => updateCreateField('status', event.target.value)} value={createForm.status}><option value="draft">Draft</option><option value="under_review">Under review</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select></label></div>{createError && <p className="text-sm text-red-300" role="alert">{createError}</p>}<div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end"><button className="rounded-xl border border-white/[0.1] px-4 py-3 text-sm font-semibold text-slate-300 hover:bg-white/[0.05]" onClick={() => setIsCreateOpen(false)} type="button">Cancel</button><button className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60" disabled={isCreating} type="submit">{isCreating ? 'Creating…' : 'Create requirement'}</button></div></form></section></div>}

      {isDetailOpen && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"><section aria-labelledby="requirement-detail-title" aria-modal="true" className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-white/[0.1] bg-[#0b1729] p-6 shadow-2xl" role="dialog"><div className="flex items-start justify-between gap-4"><div><p className="font-mono text-xs font-semibold text-blue-300">{selectedRequirement?.requirement_code || 'Requirement'}</p><h3 className="mt-2 text-xl font-bold text-white" id="requirement-detail-title">{selectedRequirement?.title || 'Loading requirement'}</h3></div><button aria-label="Close requirement details" className="rounded-lg p-2 text-slate-400 hover:bg-white/[0.06] hover:text-white" onClick={() => setIsDetailOpen(false)} type="button">×</button></div>{isDetailLoading && <div className="mt-7 space-y-4 animate-pulse"><div className="h-16 rounded-xl bg-white/[0.06]" /><div className="h-28 rounded-xl bg-white/[0.06]" /></div>}{!isDetailLoading && detailError && <div className="mt-7 rounded-xl border border-red-400/20 bg-red-400/[0.08] p-4 text-sm text-red-200" role="alert">{detailError}</div>}{!isDetailLoading && !detailError && selectedRequirement && !isEditing && <div className="mt-7 space-y-5"><div className="flex flex-wrap gap-2"><span className={`rounded-full border px-2 py-1 text-[10px] font-semibold uppercase tracking-wide ${badgeClasses(selectedRequirement.requirement_type)}`}>{labelize(selectedRequirement.requirement_type)}</span><span className={`rounded-full border px-2 py-1 text-[10px] font-semibold uppercase tracking-wide ${badgeClasses(selectedRequirement.priority)}`}>{labelize(selectedRequirement.priority)}</span><span className={`rounded-full border px-2 py-1 text-[10px] font-semibold uppercase tracking-wide ${badgeClasses(selectedRequirement.status)}`}>{labelize(selectedRequirement.status)}</span></div><div><p className="text-xs uppercase tracking-[0.14em] text-slate-500">Description</p><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-300">{selectedRequirement.description || 'No description added.'}</p></div><div className="text-xs text-slate-500">Created {formatDate(selectedRequirement.created_at)} · Updated {formatDate(selectedRequirement.updated_at)}</div><div className="flex flex-col-reverse gap-3 border-t border-white/[0.08] pt-5 sm:flex-row sm:justify-between"><button className="rounded-xl border border-red-400/20 px-4 py-3 text-sm font-semibold text-red-300 hover:bg-red-400/10 disabled:opacity-50" disabled={deletingRequirementId === selectedRequirement.id} onClick={() => handleDelete(selectedRequirement)} type="button">{deletingRequirementId === selectedRequirement.id ? 'Deleting…' : 'Delete requirement'}</button><button className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-500" onClick={() => { setEditError(''); setIsEditing(true); }} type="button">Edit requirement</button></div></div>}{!isDetailLoading && !detailError && selectedRequirement && isEditing && <form className="mt-7 space-y-4" onSubmit={handleUpdateSubmit}><div><label className="mb-2 block text-sm font-semibold text-slate-200" htmlFor="edit-requirement-title">Title</label><input className="w-full rounded-xl border border-white/[0.1] bg-[#07111f] px-4 py-3 text-sm text-white outline-none focus:border-blue-500" id="edit-requirement-title" maxLength={200} onChange={(event) => setEditForm((current) => ({ ...current, title: event.target.value }))} value={editForm.title} /></div><div><label className="mb-2 block text-sm font-semibold text-slate-200" htmlFor="edit-requirement-description">Description <span className="font-normal text-slate-500">(optional)</span></label><textarea className="min-h-28 w-full resize-y rounded-xl border border-white/[0.1] bg-[#07111f] px-4 py-3 text-sm text-white outline-none focus:border-blue-500" id="edit-requirement-description" maxLength={10000} onChange={(event) => setEditForm((current) => ({ ...current, description: event.target.value }))} value={editForm.description} /></div><div className="grid gap-3 sm:grid-cols-3"><label className="text-sm font-semibold text-slate-200">Type<select className="mt-2 w-full rounded-xl border border-white/[0.1] bg-[#07111f] px-3 py-3 text-xs text-white outline-none focus:border-blue-500" onChange={(event) => setEditForm((current) => ({ ...current, requirement_type: event.target.value as RequirementType }))} value={editForm.requirement_type}><option value="functional">Functional</option><option value="non_functional">Non-functional</option><option value="business_rule">Business rule</option><option value="constraint">Constraint</option></select></label><label className="text-sm font-semibold text-slate-200">Priority<select className="mt-2 w-full rounded-xl border border-white/[0.1] bg-[#07111f] px-3 py-3 text-xs text-white outline-none focus:border-blue-500" onChange={(event) => setEditForm((current) => ({ ...current, priority: event.target.value as RequirementPriority }))} value={editForm.priority}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="critical">Critical</option></select></label><label className="text-sm font-semibold text-slate-200">Status<select className="mt-2 w-full rounded-xl border border-white/[0.1] bg-[#07111f] px-3 py-3 text-xs text-white outline-none focus:border-blue-500" onChange={(event) => setEditForm((current) => ({ ...current, status: event.target.value as RequirementStatus }))} value={editForm.status}><option value="draft">Draft</option><option value="under_review">Under review</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select></label></div>{editError && <p className="text-sm text-red-300" role="alert">{editError}</p>}<div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end"><button className="rounded-xl border border-white/[0.1] px-4 py-3 text-sm font-semibold text-slate-300 hover:bg-white/[0.05]" onClick={() => { setIsEditing(false); setEditError(''); }} type="button">Cancel</button><button className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60" disabled={isUpdating} type="submit">{isUpdating ? 'Saving…' : 'Save changes'}</button></div></form>}</section></div>}
    </section></div>
  );
}

