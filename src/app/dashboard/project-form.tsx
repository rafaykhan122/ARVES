'use client';

import { FormEvent, useRef, useState } from 'react';
import type { Project, ProjectStatus } from './dashboard-types';

type ProjectFormValue = { name: string; description: string | null; status: ProjectStatus; invite_email?: string };
type ProjectFormProps = { initial?: Project | null; submitLabel: string; onSubmit: (value: ProjectFormValue) => Promise<void>; onCancel?: () => void; allowInvitation?: boolean };
type IconName = 'userPlus' | 'user' | 'lock' | 'info';

function Icon({ name }: { name: IconName }) {
  const paths = {
    userPlus: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.5-3.5 2.5-5.5 6.5-5.5s6 2 6.5 5.5M18 8v6M15 11h6" /></>,
    user: <><circle cx="12" cy="8" r="3.5" /><path d="M5 20c.6-3.8 2.9-5.8 7-5.8s6.4 2 7 5.8" /></>,
    lock: <><rect height="9" rx="1.5" width="12" x="6" y="10" /><path d="M9 10V7a3 3 0 0 1 6 0v3M12 14v2" /></>,
    info: <><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5M12 8h.01" /></>,
  };
  return <svg aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24">{paths[name]}</svg>;
}

export default function ProjectForm({ initial, submitLabel, onSubmit, onCancel, allowInvitation = false }: ProjectFormProps) {
  const [name, setName] = useState(initial?.name || '');
  const [description, setDescription] = useState(initial?.description || '');
  const [status, setStatus] = useState<ProjectStatus>(initial?.status || 'active');
  const [invite, setInvite] = useState(false);
  const [email, setEmail] = useState('');
  const [emailTouched, setEmailTouched] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const submitting = useRef(false);
  const emailValid = /^\S+@\S+\.\S+$/.test(email.trim());
  const emailError = invite && emailTouched && !emailValid ? 'Enter a valid Client email address.' : '';

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    if (!name.trim()) { setError('Project name is required.'); return; }
    if (invite && !emailValid) { setEmailTouched(true); setError('Enter a valid Client email address.'); return; }
    submitting.current = true;
    setSaving(true); setError('');
    try {
      await onSubmit({ name: name.trim(), description: description.trim() || null, status, ...(invite ? { invite_email: email.trim() } : {}) });
      if (!initial) { setName(''); setDescription(''); setStatus('active'); setInvite(false); setEmail(''); setEmailTouched(false); }
    } catch (requestError) { setError(requestError instanceof Error ? requestError.message : 'Project could not be saved.'); }
    finally { submitting.current = false; setSaving(false); }
  }

  return <form className="space-y-4" onSubmit={handleSubmit}>
    <div><label className="mb-2 block text-sm font-semibold text-slate-200" htmlFor="project-name">Project name <span className="font-normal text-slate-500">(required)</span></label><input className="w-full rounded-lg border px-3.5 py-2.5 text-sm outline-none" id="project-name" maxLength={150} onChange={(event) => { setName(event.target.value); setError(''); }} placeholder="e.g. Hostel Management System" required value={name} /></div>
    <div><label className="mb-2 block text-sm font-semibold text-slate-200" htmlFor="project-description">Project description <span className="font-normal text-slate-500">(optional)</span></label><textarea className="min-h-24 w-full resize-y rounded-lg border px-3.5 py-2.5 text-sm outline-none" id="project-description" maxLength={5000} onChange={(event) => setDescription(event.target.value)} placeholder="Describe the project and the problem it solves." value={description} /></div>
    <div><label className="mb-2 block text-sm font-semibold text-slate-200" htmlFor="project-status">Status</label><select className="w-full rounded-lg border px-3.5 py-2.5 text-sm outline-none" id="project-status" onChange={(event) => setStatus(event.target.value as ProjectStatus)} value={status}><option value="active">Active</option><option value="completed">Completed</option><option value="on_hold">On hold</option></select></div>
    {allowInvitation && <section className="rounded-xl border border-[var(--theme-border)] bg-transparent p-3" aria-labelledby="invite-client-heading"><label className="flex cursor-pointer items-center justify-between gap-3" htmlFor="invite-client"><span className="flex min-w-0 items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-500/10 text-blue-300"><Icon name="userPlus" /></span><span className="min-w-0"><span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-semibold text-[var(--theme-text)]" id="invite-client-heading">Invite a Client <span className="text-xs font-normal text-[var(--theme-muted)]">Optional</span></span><span id="invite-client-description" className="mt-1 block text-xs leading-5 text-[var(--theme-muted)]">Invite a client now or later from the project workspace.</span></span></span><span className="relative shrink-0"><input aria-label="Invite a Client" aria-describedby="invite-client-description" className="peer sr-only" checked={invite} id="invite-client" onChange={(event) => { setInvite(event.target.checked); setEmailTouched(false); setError(''); }} type="checkbox" /><span aria-hidden="true" className="block h-6 w-11 rounded-full bg-[var(--theme-border)] transition-colors peer-checked:bg-[var(--theme-accent)] peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--theme-accent-hover)] after:absolute after:left-1 after:top-1 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-5" /></span></label>{invite && <div className="mt-3"><label className="mb-2 block text-sm font-semibold text-[var(--theme-text)]" htmlFor="project-invite-email">Client email address</label><input aria-describedby={emailError ? 'project-invite-email-error' : undefined} aria-invalid={Boolean(emailError)} className="w-full rounded-lg border px-3.5 py-2.5 text-sm outline-none" id="project-invite-email" onBlur={() => setEmailTouched(true)} onChange={(event) => { setEmail(event.target.value); setError(''); }} placeholder="client@example.com" type="email" value={email} />{emailError && <p className="mt-1.5 text-xs text-red-300" id="project-invite-email-error" role="alert">{emailError}</p>}<div className="mt-3 flex items-center gap-2 rounded-lg bg-blue-500/[0.06] px-3 py-2.5 text-xs text-slate-400"><Icon name="user" /><span className="flex-1">Project role: <strong className="text-slate-200">Client</strong></span><Icon name="lock" /></div><p className="mt-3 flex items-center gap-2 text-xs leading-5 text-slate-400"><Icon name="info" />An invitation email will be sent when you create the project.</p></div>}</section>}
    {error && <p className="text-sm text-red-300" role="alert">{error}</p>}
    <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">{onCancel && <button className="rounded-lg border px-4 py-2.5 text-sm font-semibold text-slate-300 hover:bg-white/[0.06]" onClick={onCancel} type="button">Cancel</button>}<button className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60" disabled={saving} type="submit">{saving ? 'Saving…' : invite ? 'Create project & invite' : submitLabel}</button></div>
  </form>;
}
