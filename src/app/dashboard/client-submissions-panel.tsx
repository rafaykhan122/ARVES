'use client';

import { useCallback, useEffect, useState } from 'react';
import { retainEqual } from './workspace-refresh';
import { ApiError, dashboardApi } from './api';
import ClientClarificationsPanel from './client-clarifications-panel';
import { useCollaborationPolling } from '@/lib/use-collaboration-polling';

type Submission = {
  id: string; project_id: string; client_user_id: string; client_name: string; client_email: string;
  business_problem: string | null; project_objectives: string | null; target_users: string | null;
  expected_features: string | null; business_rules: string | null; constraints: string | null; additional_context: string | null;
  status: 'DRAFT' | 'SUBMITTED' | 'UNDER_REVIEW' | 'REVIEWED'; created_at: string; updated_at: string; submitted_at: string | null;
  review_history: { id: string; actor_id: string; actor_name: string; previous_status: Submission['status']; new_status: Submission['status']; created_at: string }[];
};

function label(status: Submission['status']) { return status === 'UNDER_REVIEW' ? 'Under review' : status[0] + status.slice(1).toLowerCase(); }
function badge(status: Submission['status']) { return status === 'REVIEWED' ? 'border-emerald-400/25 bg-emerald-400/10 text-emerald-300' : status === 'UNDER_REVIEW' ? 'border-amber-400/25 bg-amber-400/10 text-amber-300' : status === 'SUBMITTED' ? 'border-blue-400/25 bg-blue-400/10 text-blue-300' : 'border-slate-400/25 bg-slate-400/10 text-slate-300'; }
function date(value: string | null) { if (!value) return 'Not submitted'; const parsed = new Date(value); return Number.isNaN(parsed.getTime()) ? 'Date unavailable' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(parsed); }

export default function ClientSubmissionsPanel({ projectId }: { projectId: string }) {
  const [items, setItems] = useState<Submission[]>([]);
  const [selected, setSelected] = useState<Submission | null>(null);
  const [filter, setFilter] = useState('');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('newest');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (background = false) => {
    if (!background) setLoading(true); setError('');
    try { const params = new URLSearchParams({ page_size: '100', sort }); if (search.trim()) params.set('search', search.trim()); if (filter) params.set('status', filter); const data = await dashboardApi<Submission[]>(`/api/projects/${projectId}/client-submissions/?${params.toString()}`); const visible = data.filter(item => item.status !== 'DRAFT'); setItems(current => retainEqual(current, visible)); setSelected(current => current ? retainEqual(current, visible.find(item => item.id === current.id) ?? null) : null); }
    catch (requestError: unknown) { setError(requestError instanceof ApiError ? requestError.message : 'Client submissions could not be loaded.'); }
    finally { if (!background) setLoading(false); }
  }, [filter, projectId, search, sort]);
  useEffect(() => { const timer = window.setTimeout(() => { void load(); }, 0); return () => window.clearTimeout(timer); }, [load]);
  useCollaborationPolling(() => load(true), { dependencyKey: `${projectId}:${search}:${filter}:${sort}`, intervalMs: 7000 });

  async function changeStatus(status: 'UNDER_REVIEW' | 'REVIEWED') {
    if (!selected) return;
    setBusy(true); setError('');
    try { const updated = await dashboardApi<Submission>(`/api/projects/${projectId}/client-submissions/${selected.id}/status`, { method: 'PATCH', body: { status } }); setItems(current => retainEqual(current, current.map((item) => item.id === updated.id ? updated : item))); setSelected(current => retainEqual(current, updated)); }
    catch (requestError: unknown) { setError(requestError instanceof ApiError ? requestError.message : 'Review status could not be updated.'); }
    finally { setBusy(false); }
  }

  async function openSubmission(item: Submission) {
    if (item.status === 'DRAFT') return;
    setBusy(true); setError('');
    try { const opened = await dashboardApi<Submission>(`/api/projects/${projectId}/client-submissions/${item.id}/open`, { method: 'POST' }); setItems(current => retainEqual(current, current.map((entry) => entry.id === opened.id ? opened : entry))); setSelected(current => retainEqual(current, opened)); }
    catch (requestError: unknown) { setError(requestError instanceof ApiError ? requestError.message : 'Client submission could not be opened for review.'); }
    finally { setBusy(false); }
  }

  return <section className="mt-6 space-y-5" aria-labelledby="client-submissions-title"><div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-300">Client input</p><h2 className="mt-2 text-2xl font-bold text-slate-100" id="client-submissions-title">Client Submissions</h2><p className="mt-1 text-sm text-slate-500">Review raw Client context separately from formal software requirements.</p></div><div className="flex flex-col gap-3 sm:flex-row"><label className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Search<input aria-label="Search client submissions" className="mt-2 w-full rounded-xl border border-white/[0.1] bg-[#07111f] px-3 py-2.5 text-xs text-white outline-none sm:w-56" onChange={(event) => setSearch(event.target.value)} placeholder="Client, email, or problem" value={search} /></label><label className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Status<select aria-label="Filter client submissions by status" className="mt-2 rounded-xl border border-white/[0.1] bg-[#07111f] px-3 py-2.5 text-xs text-white outline-none" onChange={(event) => setFilter(event.target.value)} value={filter}><option value="">All submissions</option><option value="SUBMITTED">Submitted</option><option value="UNDER_REVIEW">Under review</option><option value="REVIEWED">Reviewed</option></select></label><label className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Sort<select aria-label="Sort client submissions" className="mt-2 rounded-xl border border-white/[0.1] bg-[#07111f] px-3 py-2.5 text-xs text-white outline-none" onChange={(event) => setSort(event.target.value)} value={sort}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="updated">Recently updated</option><option value="client">Client name A–Z</option><option value="status">Status</option></select></label></div></div><p className="text-xs text-slate-500">{items.length} matching submission{items.length === 1 ? '' : 's'}</p>
    {error && <p className="rounded-xl border border-red-400/20 bg-red-400/[0.08] p-3 text-sm text-red-200" role="alert">{error}</p>}
    {loading && <p className="rounded-xl border border-white/[0.08] bg-white/[0.035] p-6 text-sm text-slate-500" role="status">Loading Client submissions…</p>}
    {!loading && !items.length && <p className="rounded-xl border border-dashed border-white/[0.12] p-8 text-sm text-slate-500">No Client submissions match the current search and filters.</p>}
    {!loading && items.length > 0 && <div className="grid gap-4 lg:grid-cols-2">{items.map((item) => <button className={`rounded-2xl border p-5 text-left transition hover:border-blue-400/30 ${selected?.id === item.id ? 'border-blue-400/50 bg-blue-500/[0.08]' : 'border-white/[0.08] bg-white/[0.035]'}`} key={item.id} onClick={() => void openSubmission(item)} type="button"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><h3 className="break-words text-base font-semibold text-slate-100">{item.client_name}</h3><p className="mt-1 break-all text-xs text-slate-500">{item.client_email}</p></div><span className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide ${badge(item.status)}`}>{label(item.status)}</span></div><p className="mt-4 line-clamp-3 text-sm leading-6 text-slate-400">{item.business_problem || 'No business problem provided.'}</p><div className="mt-4 flex flex-wrap gap-3 text-xs text-slate-500"><span>Submitted: {date(item.submitted_at)}</span><span>Updated: {date(item.updated_at)}</span></div></button>)}</div>}
    {selected && <><article className="rounded-2xl border border-white/[0.08] bg-white/[0.045] p-5 shadow-sm sm:p-6"><div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start"><div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-blue-300">Submission detail</p><h3 className="mt-2 text-xl font-bold text-slate-100">{selected.client_name}</h3><p className="mt-1 text-xs text-slate-500">{selected.client_email} · Created {date(selected.created_at)} · Submitted {date(selected.submitted_at)} · Updated {date(selected.updated_at)}</p></div><span className={`w-fit rounded-full border px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide ${badge(selected.status)}`}>{label(selected.status)}</span></div><div className="mt-6 grid gap-5 md:grid-cols-2">{[['Business problem', selected.business_problem], ['Project objectives', selected.project_objectives], ['Target users', selected.target_users], ['Expected features', selected.expected_features], ['Business rules', selected.business_rules], ['Constraints', selected.constraints], ['Additional context', selected.additional_context]].map(([heading, value]) => <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-4" key={heading as string}><h4 className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">{heading}</h4><p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-300">{value || 'Not provided.'}</p></div>)}</div><div className="mt-6 border-t border-white/[0.08] pt-5"><h4 className="text-sm font-semibold text-slate-200">Review history</h4>{selected.review_history.length ? <ol className="mt-3 space-y-3">{selected.review_history.map((event) => <li className="flex gap-3 text-sm" key={event.id}><span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-blue-400" /><span><strong className="text-slate-300">{label(event.new_status)}</strong><span className="text-slate-500"> by {event.actor_name} · {date(event.created_at)}</span></span></li>)}</ol> : <p className="mt-2 text-sm text-slate-500">No review history is available for this submission.</p>}</div>{selected.status === 'UNDER_REVIEW' && <div className="mt-6 flex justify-end border-t border-white/[0.08] pt-5"><button className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50" disabled={busy} onClick={() => void changeStatus('REVIEWED')} type="button">Mark as Reviewed</button></div>}</article><ClientClarificationsPanel projectId={projectId} submissionId={selected.id} /></>}
  </section>;
}
