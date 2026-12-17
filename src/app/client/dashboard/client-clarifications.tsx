'use client';

import { useEffect, useState } from 'react';
import { ApiError, dashboardApi } from '../../dashboard/api';
import { useCollaborationPolling } from '@/lib/use-collaboration-polling';

type Clarification = { id: string; question: string; field_reference: string | null; status: 'OPEN' | 'ANSWERED' | 'RESOLVED'; created_at: string; updated_at: string; resolved_at: string | null; responses: { id: string; client_name: string; response_text: string; created_at: string }[] };
function label(status: Clarification['status']) { return status === 'OPEN' ? 'Open' : status === 'ANSWERED' ? 'Answered' : 'Resolved'; }
function badge(status: Clarification['status']) { return status === 'OPEN' ? 'border-amber-400/25 bg-amber-400/10 text-amber-300' : status === 'ANSWERED' ? 'border-blue-400/25 bg-blue-400/10 text-blue-300' : 'border-emerald-400/25 bg-emerald-400/10 text-emerald-300'; }
const fieldLabels: Record<string, string> = { business_problem: 'Business Problem', project_objectives: 'Project Objectives', target_users: 'Target Users', expected_features: 'Expected Features', business_rules: 'Business Rules', constraints: 'Constraints', additional_context: 'Additional Context' };
function fieldLabel(field: string | null) { if (!field) return 'General question'; return fieldLabels[field] || field.replaceAll('_', ' ').replace(/\b\w/g, (character) => character.toUpperCase()); }

export default function ClientClarifications({ projectId, active = true }: { projectId: string; active?: boolean }) {
  const [submissionId, setSubmissionId] = useState('');
  const [items, setItems] = useState<Clarification[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  async function load(submission: string, background = false) {
    try { setItems(await dashboardApi<Clarification[]>(`/api/projects/${projectId}/clarifications/?submission_id=${encodeURIComponent(submission)}`)); }
    catch (requestError: unknown) { setError(requestError instanceof ApiError && requestError.status === 404 ? 'Clarifications are available after you submit your intake.' : 'Clarifications could not be loaded.'); }
    finally { if (!background) setLoading(false); }
  }
  useEffect(() => { if (!active) return undefined; let mounted = true; dashboardApi<{ id: string; status: string }[]>(`/api/projects/${projectId}/client-submissions/`).then((submissions) => { const submitted = submissions.find((item) => item.status !== 'DRAFT'); if (mounted && submitted) { setSubmissionId(submitted.id); void load(submitted.id); } else if (mounted) setLoading(false); }).catch(() => { if (mounted) { setError('Clarifications could not be loaded.'); setLoading(false); } }); return () => { mounted = false; }; }, [projectId, active]); // eslint-disable-line react-hooks/exhaustive-deps
  useCollaborationPolling(() => submissionId ? load(submissionId, true) : Promise.resolve(), { enabled: Boolean(submissionId) && active, dependencyKey: `${projectId}:${submissionId}`, intervalMs: 7000 });

  async function answer(item: Clarification) {
    const responseText = answers[item.id]?.trim(); if (!responseText || !submissionId) return;
    setBusy(item.id); setError('');
    try { const updated = await dashboardApi<Clarification>(`/api/projects/${projectId}/clarifications/${item.id}/responses`, { method: 'POST', body: { response_text: responseText } }); setItems((current) => current.map((currentItem) => currentItem.id === updated.id ? updated : currentItem)); setAnswers((current) => ({ ...current, [item.id]: '' })); }
    catch (requestError: unknown) { setError(requestError instanceof ApiError ? requestError.message : 'Your response could not be submitted.'); }
    finally { setBusy(''); }
  }

  return <section id="clarifications" className="mt-6 rounded-2xl border border-white/[0.08] bg-white/[0.045] p-5 shadow-sm sm:p-6" aria-labelledby="client-clarifications-title"><div><h2 className="text-xl font-bold text-slate-100" id="client-clarifications-title">Clarifications</h2></div>{error && <p className="mt-4 rounded-xl border border-red-400/20 bg-red-400/[0.08] p-3 text-sm text-red-200" role="alert">{error}</p>}{loading && <p className="mt-5 text-sm text-slate-500" role="status">Loading clarifications…</p>}{!loading && !submissionId && <p className="mt-5 rounded-xl border border-dashed border-white/[0.12] p-6 text-sm text-slate-500">Submit your requirements intake before clarification questions become available.</p>}{!loading && submissionId && !items.length && <p className="mt-5 rounded-xl border border-dashed border-white/[0.12] p-6 text-sm text-slate-500">No clarification questions yet.</p>}{items.length > 0 && <div className="mt-5 space-y-4">{items.map((item) => <article className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-4" key={item.id}><div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start"><div><span className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">{fieldLabel(item.field_reference)}</span><h3 className="mt-2 text-base font-semibold text-slate-100">{item.question}</h3></div><span className={`w-fit rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide ${badge(item.status)}`}>{label(item.status)}</span></div>{item.responses.length > 0 && <div className="mt-4 space-y-2">{item.responses.map((response) => <div className="rounded-lg border border-blue-400/10 bg-blue-500/[0.04] p-3" key={response.id}><p className="text-xs text-slate-500">Your response</p><p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-300">{response.response_text}</p></div>)}</div>}{item.status === 'OPEN' && <div className="mt-4"><label className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500" htmlFor={`clarification-response-${item.id}`}>Your response<textarea aria-label={`Response to ${item.question}`} className="mt-2 min-h-24 w-full resize-y rounded-xl border border-white/[0.1] bg-[#07111f] px-4 py-3 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-blue-500" disabled={busy === item.id} id={`clarification-response-${item.id}`} onChange={(event) => setAnswers((current) => ({ ...current, [item.id]: event.target.value }))} placeholder="Write a clear response" value={answers[item.id] || ''} /></label><button className="mt-3 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50" disabled={busy === item.id || !answers[item.id]?.trim()} onClick={() => void answer(item)} type="button">{busy === item.id ? 'Sending…' : 'Send Response'}</button></div>}{item.status === 'RESOLVED' && <p className="mt-4 text-xs text-emerald-300">This clarification is resolved. It can be reopened by your Requirements Engineer if more information is needed.</p>}</article>)}</div>}</section>;
}
