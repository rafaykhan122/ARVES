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
  documents: { id: string; original_filename: string; file_size: number; extraction_status: string; extraction_error: string | null; extracted_fields: Partial<Fields>; missing_fields: string[]; created_at: string }[];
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

function ReadOnlyIntakeSummary({ submission }: { submission: Submission }) {
  const explanation = submission.status === 'REVIEWED' ? 'This intake has been reviewed. Your submitted information is available for reference.' : 'Your requirements have been submitted and are awaiting review.';
  return <div className="mt-6 space-y-4"><p className="rounded-xl border border-blue-400/20 bg-blue-500/[0.06] p-4 text-sm text-blue-200" role="status">{explanation}</p><h3 className="text-sm font-semibold uppercase tracking-[0.12em] text-slate-400">Submitted Requirements</h3><div className="grid gap-3 sm:grid-cols-2">{labels.map((item) => <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-4" key={item.key}><p className="text-xs font-semibold text-slate-500">{item.label}</p><p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-200">{submission[item.key] || 'Not provided'}</p></div>)}</div>{submission.documents.length > 0 && <div><h3 className="text-sm font-semibold uppercase tracking-[0.12em] text-slate-400">Attached Documents</h3><div className="mt-3 space-y-2">{submission.documents.map((document) => <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3 text-sm text-slate-300" key={document.id}>{document.original_filename}<span className="ml-2 text-xs text-slate-500">{Math.ceil(document.file_size / 1024)} KB</span></div>)}</div></div>}</div>;
}

export default function ClientRequirementsIntake({ projectId, active = true }: { projectId: string; active?: boolean }) {
  const [submission, setSubmission] = useState<Submission | null>(null);
  const [fields, setFields] = useState<Fields>(emptyFields);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [initialLoadFailed, setInitialLoadFailed] = useState(false);
  const [method, setMethod] = useState<string>('');

  async function loadSubmission(background = false) {
    try {
      const items = await dashboardApi<Submission[]>(`/api/projects/${projectId}/client-submissions/`);
      const next = items[0];
      if (next) { setSubmission(next); if (!dirty) setFields(toClientSubmissionPayload(next)); if (!method) setMethod('both'); }
      if (!background) setInitialLoadFailed(false);
    } catch (requestError: unknown) {
      if (!background) { setInitialLoadFailed(true); setError(requestError instanceof ApiError && requestError.status === 404 ? 'Requirements intake is unavailable for this project.' : 'Unable to load your requirements intake.'); }
    } finally { if (!background) setLoading(false); }
  }
  useEffect(() => { if (!active) return undefined; const timer = window.setTimeout(() => { void loadSubmission(); }, 0); return () => window.clearTimeout(timer); }, [projectId, active]); // eslint-disable-line react-hooks/exhaustive-deps
  useCollaborationPolling(() => loadSubmission(true), { enabled: Boolean(projectId) && active, dependencyKey: projectId, intervalMs: 8000 });

  function updateField(key: keyof Fields, value: string) { setDirty(true); setFields((current) => ({ ...current, [key]: value })); setMessage(''); setError(''); }
  async function uploadDocument(file: File) {
    setUploading(true); setMessage(''); setError('');
    try {
      let current = submission;
      if (!current) { current = await dashboardApi<Submission>(`/api/projects/${projectId}/client-submissions/`, { method: 'POST' }); setSubmission(current); }
      if (!current || current.status !== 'DRAFT') throw new Error('Only draft intakes can receive documents.');
      const form = new FormData(); form.append('document', file);
      const document = await dashboardApi<Submission['documents'][number]>(`/api/projects/${projectId}/client-submissions/${current.id}/documents`, { method: 'POST', body: form });
      setSubmission((previous) => previous ? { ...previous, documents: [...previous.documents, document] } : previous);
      const extracted = document.extracted_fields || {};
      setFields((previous) => { const next = { ...previous }; (Object.keys(extracted) as (keyof Fields)[]).forEach((key) => { if (!next[key].trim() && typeof extracted[key] === 'string') next[key] = extracted[key] as string; }); return next; });
      setDirty(Object.keys(extracted).length > 0); setMessage(document.extraction_status === 'AI_EXTRACTED' ? 'Document processed. Review the populated fields before saving.' : 'Document text extracted. AI mapping is unavailable; complete the fields manually.');
    } catch (requestError: unknown) { setError(requestError instanceof ApiError ? requestError.message : requestError instanceof Error ? requestError.message : 'Document could not be processed.'); }
    finally { setUploading(false); }
  }
  async function removeDocument(documentId: string) {
    setUploading(true); setError('');
    try { await dashboardApi<void>(`/api/projects/${projectId}/client-submissions/${submission!.id}/documents/${documentId}`, { method: 'DELETE' }); setSubmission((previous) => previous ? { ...previous, documents: previous.documents.filter((document) => document.id !== documentId) } : previous); setMessage('Document removed from the draft.'); }
    catch (requestError: unknown) { setError(requestError instanceof ApiError ? requestError.message : 'Document could not be removed.'); }
    finally { setUploading(false); }
  }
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
  return <section id="requirements-intake" aria-labelledby="client-requirements-intake-title" className="mt-6 rounded-2xl border border-white/[0.08] bg-white/[0.045] p-5 shadow-sm sm:p-6"><div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start"><div><h2 className="text-xl font-bold text-slate-100" id="client-requirements-intake-title">Requirements Intake</h2></div>{submission && <span className={`w-fit rounded-full border px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide ${statusClass(submission.status)}`}>{statusLabel(submission.status)}</span>}</div>
    {!loading && !readOnly && !method && <div className="mt-6 grid gap-3 md:grid-cols-3">{([{ id: 'manual', title: 'Fill in manually', description: 'Answer a few simple questions about your project.' }, { id: 'upload', title: 'Upload a document', description: 'Upload a PDF, DOCX or TXT file to share your requirements.' }, { id: 'both', title: 'Use both methods', description: 'Combine uploaded documents with your own answers.' }] as const).map((option) => <button aria-pressed={method === option.id} className="rounded-xl border border-white/[0.1] bg-white/[0.025] p-4 text-left transition hover:border-blue-400/50 hover:bg-blue-500/[0.06] focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-400" key={option.id} onClick={() => setMethod(option.id)} type="button"><span className="text-sm font-semibold text-slate-100">{option.title}</span><span className="mt-1 block text-xs leading-5 text-slate-400">{option.description}</span></button>)}</div>}
    {!loading && !readOnly && (method === 'upload' || method === 'both') && <div className="mt-6 rounded-xl border border-white/[0.08] bg-white/[0.025] p-4"><div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center"><div><p className="text-sm font-semibold text-slate-200">Upload a requirements document</p><p className="mt-1 text-xs text-slate-500">PDF, DOCX or TXT. Review extracted fields before saving.</p></div><label className="inline-flex cursor-pointer items-center justify-center rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-500"><input accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain" className="sr-only" disabled={busy || uploading} onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void uploadDocument(file); }} type="file" />{uploading ? 'Processing…' : 'Upload Document'}</label></div>{submission?.documents?.length ? <div className="mt-3 space-y-2">{submission.documents.map((document) => <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.08] p-3 text-xs" key={document.id}><span className="text-slate-300">{document.original_filename} <span className="text-slate-500">({Math.ceil(document.file_size / 1024)} KB)</span></span><span className={document.extraction_status === 'AI_EXTRACTED' ? 'text-emerald-300' : 'text-amber-300'}>{document.extraction_status === 'AI_EXTRACTED' ? 'Fields populated' : 'Text extracted; manual completion needed'}</span><button className="font-semibold text-red-300 hover:text-red-200" disabled={uploading} onClick={() => void removeDocument(document.id)} type="button">Remove</button></div>)}</div> : null}{submission?.documents?.some((document) => document.missing_fields.length) && <p className="mt-3 text-xs text-amber-200">Still incomplete: {Array.from(new Set(submission.documents.flatMap((document) => document.missing_fields))).join(', ').replaceAll('_', ' ')}.</p>}</div>}
    {loading && <p className="mt-6 text-sm text-slate-500" role="status">Loading your intake…</p>}
    {!loading && readOnly && <ReadOnlyIntakeSummary submission={submission!} />}
    {!loading && initialLoadFailed ? <div className="mt-6 rounded-xl border border-red-400/20 bg-red-400/[0.08] p-4 text-sm text-red-200" role="alert">{error}<button className="ml-3 font-semibold underline" onClick={() => { setInitialLoadFailed(false); setLoading(true); setError(''); void loadSubmission(); }} type="button">Retry</button></div> : !loading && !readOnly && method && <form className="mt-6 space-y-5" onSubmit={(event) => { event.preventDefault(); void submit(); }}><p className="text-sm text-slate-400">{labels.filter((item) => item.required && fields[item.key]?.trim()).length} of 4 required fields completed</p>{labels.map((item) => <div key={item.key}><label className="mb-2 block text-sm font-semibold text-slate-200" htmlFor={`client-intake-${item.key}`}>{item.label}{item.required && <span className="ml-1 text-blue-300" title="Required">*</span>}<span className="mt-1 block text-xs font-normal text-slate-500">{item.hint}</span></label><textarea aria-describedby={`client-intake-${item.key}-hint`} className="min-h-24 w-full resize-y rounded-xl border border-white/[0.1] bg-[#07111f] px-4 py-3 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 disabled:cursor-not-allowed disabled:opacity-70" disabled={busy} id={`client-intake-${item.key}`} maxLength={item.key === 'expected_features' || item.key === 'business_rules' ? 10000 : item.key === 'target_users' || item.key === 'constraints' || item.key === 'additional_context' ? 5000 : 5000} onChange={(event) => updateField(item.key, event.target.value)} placeholder={item.hint} value={fields[item.key] || ''} /><span className="sr-only" id={`client-intake-${item.key}-hint`}>{item.hint}</span></div>)}{error && <p className="rounded-xl border border-red-400/20 bg-red-400/[0.08] p-3 text-sm text-red-200" role="alert">{error}</p>}{message && <p className="rounded-xl border border-emerald-400/20 bg-emerald-400/[0.08] p-3 text-sm text-emerald-200" role="status">{message}</p>}<div className="flex flex-col-reverse gap-3 border-t border-white/[0.08] pt-5 sm:flex-row sm:justify-end"><button className="rounded-xl border border-white/[0.1] px-5 py-3 text-sm font-semibold text-slate-300 hover:bg-white/[0.05] disabled:opacity-50" disabled={busy} onClick={() => void saveDraft()} type="button">{busy ? 'Saving…' : 'Save Draft'}</button><button className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50" disabled={busy} type="submit">{busy ? 'Submitting…' : 'Submit Intake'}</button></div></form>}
    {!loading && !readOnly && method && <div className="mt-4 flex justify-end"><button className="text-xs font-semibold text-blue-300 hover:text-blue-200" disabled={busy || uploading} onClick={() => setMethod('')} type="button">Change method</button></div>}
  </section>;
}
