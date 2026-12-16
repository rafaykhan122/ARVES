'use client';

import { useEffect, useState } from 'react';
import { ApiError, dashboardApi } from '../../dashboard/api';
import { toClientSubmissionPayload, type ClientSubmissionEditableFields } from './client-intake-payload';
import { useCollaborationPolling } from '@/lib/use-collaboration-polling';

type Submission = {
  id: string;
  project_id: string;
  client_user_id: string;
  client_name: string;
  client_email: string;
  business_problem: string | null;
  project_objectives: string | null;
  target_users: string | null;
  expected_features: string | null;
  business_rules: string | null;
  constraints: string | null;
  additional_context: string | null;
  status: 'DRAFT' | 'SUBMITTED' | 'UNDER_REVIEW' | 'REVIEWED';
  created_at: string;
  updated_at: string;
  submitted_at: string | null;
};

type Fields = ClientSubmissionEditableFields;
const emptyFields: Fields = { business_problem: '', project_objectives: '', target_users: '', expected_features: '', business_rules: '', constraints: '', additional_context: '' };
const labels: { key: keyof Fields; label: string; hint: string; required?: boolean }[] = [
  { key: 'business_problem', label: 'Business problem', hint: 'What problem should this project solve?', required: true },
  { key: 'project_objectives', label: 'Project objectives', hint: 'What outcomes should the project achieve?', required: true },
  { key: 'target_users', label: 'Target users', hint: 'Who will use or benefit from the project?', required: true },
  { key: 'expected_features', label: 'Expected features', hint: 'Describe the capabilities you expect.', required: true },
  { key: 'business_rules', label: 'Business rules', hint: 'List policies, decisions, or domain rules.' },
  { key: 'constraints', label: 'Constraints', hint: 'Mention budget, timeline, technical, or regulatory constraints.' },
  { key: 'additional_context', label: 'Additional context', hint: 'Anything else the Requirements Engineer should know?' },
];

function statusLabel(status: Submission['status']) { return status === 'UNDER_REVIEW' ? 'Under review' : status[0] + status.slice(1).toLowerCase(); }
function statusClass(status: Submission['status']) { return status === 'REVIEWED' ? 'border-emerald-400/25 bg-emerald-400/10 text-emerald-300' : status === 'UNDER_REVIEW' ? 'border-amber-400/25 bg-amber-400/10 text-amber-300' : status === 'SUBMITTED' ? 'border-blue-400/25 bg-blue-400/10 text-blue-300' : 'border-slate-400/25 bg-slate-400/10 text-slate-300'; }

export default function ClientRequirementsIntake({ projectId }: { projectId: string }) {
  const [submission, setSubmission] = useState<Submission | null>(null);
  const [fields, setFields] = useState<Fields>(emptyFields);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false);

  async function loadSubmission(background = false) {
    try {
      const items = await dashboardApi<Submission[]>(`/api/projects/${projectId}/client-submissions/`);
      const next = items[0];
      if (next) { setSubmission(next); if (!dirty) setFields(toClientSubmissionPayload(next)); }
    } catch (requestError: unknown) {
      if (requestError instanceof ApiError && requestError.status === 404) setError('Requirements intake is unavailable for this project.');
      else if (!background) setError('Unable to load your requirements intake.');
    } finally { if (!background) setLoading(false); }
  }
  useEffect(() => {
    void loadSubmission();
  }, [projectId]);
  useCollaborationPolling(() => loadSubmission(true), { enabled: Boolean(projectId), dependencyKey: projectId, intervalMs: 8000 });

  function updateField(key: keyof Fields, value: string) { setDirty(true); setFields((current) => ({ ...current, [key]: value })); setMessage(''); setError(''); }
  function validate() { const missing = labels.filter((item) => item.required && !fields[item.key]?.trim()).map((item) => item.label); return missing; }

  async function saveDraft() {
    setBusy(true); setMessage(''); setError('');
    try {
      let current = submission;
      if (!current) { current = await dashboardApi<Submission>(`/api/projects/${projectId}/client-submissions/`, { method: 'POST' }); setSubmission(current); }
      if (!current) throw new Error('Draft could not be created.');
      const updated = await dashboardApi<Submission>(`/api/projects/${projectId}/client-submissions/${current.id}`, { method: 'PATCH', body: toClientSubmissionPayload(fields) });
      setSubmission(updated); setFields(toClientSubmissionPayload(updated)); setDirty(false); setMessage('Draft saved.');
    } catch (requestError: unknown) { setError(requestError instanceof ApiError && requestError.status === 422 ? 'Please complete the intake fields with valid information.' : requestError instanceof ApiError ? requestError.message : 'Draft could not be saved.'); }
    finally { setBusy(false); }
  }

  async function submit() {
    const missing = validate();
    if (missing.length) { setError(`Complete required fields: ${missing.join(', ')}.`); return; }
    setBusy(true); setMessage(''); setError('');
    try {
      let current = submission;
      if (!current) { current = await dashboardApi<Submission>(`/api/projects/${projectId}/client-submissions/`, { method: 'POST' }); }
      if (!current) throw new Error('Draft could not be created.');
      if (current.status === 'DRAFT') { current = await dashboardApi<Submission>(`/api/projects/${projectId}/client-submissions/${current.id}`, { method: 'PATCH', body: toClientSubmissionPayload(fields) }); }
      const submitted = await dashboardApi<Submission>(`/api/projects/${projectId}/client-submissions/${current.id}/submit`, { method: 'POST' });
      setSubmission(submitted); setFields(toClientSubmissionPayload(submitted)); setDirty(false); setMessage('Requirements intake submitted to the Requirements Engineer.');
    } catch (requestError: unknown) { setError(requestError instanceof ApiError && requestError.status === 422 ? 'Please complete the required intake fields before submitting.' : requestError instanceof ApiError ? requestError.message : 'Submission could not be completed.'); }
    finally { setBusy(false); }
  }

  const readOnly = Boolean(submission && submission.status !== 'DRAFT');
  return <section aria-labelledby="client-requirements-intake-title" className="mt-6 rounded-2xl border border-white/[0.08] bg-white/[0.045] p-5 shadow-sm sm:p-6"><div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-300">Client input</p><h2 className="mt-2 text-xl font-bold text-slate-100" id="client-requirements-intake-title">Requirements Intake</h2><p className="mt-1 max-w-2xl text-sm leading-6 text-slate-500">Share the business context your Requirements Engineer should understand before formal requirements are prepared.</p></div>{submission && <span className={`w-fit rounded-full border px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide ${statusClass(submission.status)}`}>{statusLabel(submission.status)}</span>}</div>
    {loading && <p className="mt-6 text-sm text-slate-500" role="status">Loading your intake…</p>}
    {!loading && <form className="mt-6 space-y-5" onSubmit={(event) => { event.preventDefault(); void submit(); }}>{labels.map((item) => <div key={item.key}><label className="mb-2 block text-sm font-semibold text-slate-200" htmlFor={`client-intake-${item.key}`}>{item.label}{item.required && <span className="ml-1 text-blue-300" title="Required">*</span>}<span className="mt-1 block text-xs font-normal text-slate-500">{item.hint}</span></label><textarea aria-describedby={`client-intake-${item.key}-hint`} className="min-h-24 w-full resize-y rounded-xl border border-white/[0.1] bg-[#07111f] px-4 py-3 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 disabled:cursor-not-allowed disabled:opacity-70" disabled={readOnly || busy} id={`client-intake-${item.key}`} maxLength={item.key === 'expected_features' || item.key === 'business_rules' ? 10000 : item.key === 'target_users' || item.key === 'constraints' || item.key === 'additional_context' ? 5000 : 5000} onChange={(event) => updateField(item.key, event.target.value)} placeholder={item.hint} value={fields[item.key] || ''} /><span className="sr-only" id={`client-intake-${item.key}-hint`}>{item.hint}</span></div>)}{readOnly && <p className="rounded-xl border border-blue-400/20 bg-blue-500/[0.06] p-4 text-sm text-blue-200" role="status">This intake has been {statusLabel(submission!.status).toLowerCase()} and is read-only. Your submitted information remains available for review.</p>}{error && <p className="rounded-xl border border-red-400/20 bg-red-400/[0.08] p-3 text-sm text-red-200" role="alert">{error}</p>}{message && <p className="rounded-xl border border-emerald-400/20 bg-emerald-400/[0.08] p-3 text-sm text-emerald-200" role="status">{message}</p>}{!readOnly && <div className="flex flex-col-reverse gap-3 border-t border-white/[0.08] pt-5 sm:flex-row sm:justify-end"><button className="rounded-xl border border-white/[0.1] px-5 py-3 text-sm font-semibold text-slate-300 hover:bg-white/[0.05] disabled:opacity-50" disabled={busy} onClick={() => void saveDraft()} type="button">{busy ? 'Saving…' : 'Save Draft'}</button><button className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50" disabled={busy} type="submit">{busy ? 'Submitting…' : 'Submit Intake'}</button></div>}</form>}
  </section>;
}
