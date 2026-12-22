'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { apiBase } from '@/lib/api-base';
import { ApiError, dashboardApi } from '../../dashboard/api';
import { clearInvitationToken, getInvitationToken, setInvitationToken } from '@/components/role-routing';
import { SignupAuthFrame, SignupForm } from '@/components/signup-experience';

type Invitation = { project_id: string; project_name: string; recipient_email: string; expires_at: string };
type Account = { email: string; role: string };

class InvitationRequestError extends Error { status: number; constructor(status: number, message: string) { super(message); this.status = status; } }

async function invitationRequest(path: string, body: object) {
  const response = await fetch(`${apiBase()}/api/invitations/${path}`, { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const result = await response.json().catch(() => null) as { detail?: unknown } | null;
  if (!response.ok) throw new InvitationRequestError(response.status, typeof result?.detail === 'string' ? result.detail : 'Check the invitation, full name and password requirements and try again.');
  return result;
}

function invitationDescription() {
  return <>You&apos;ve been invited to collaborate on a project in ARVES.</>;
}

function invitationExpiry(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date unavailable';
  return new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(date);
}

function InvitationDetails({ invitation }: { invitation: Invitation }) {
  return <dl className="mt-5 grid gap-3 rounded-xl border border-[var(--theme-border)] bg-[var(--theme-card-secondary)] p-4 text-sm sm:grid-cols-2"><div className="min-w-0 sm:col-span-2"><dt className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--theme-muted)]">Project</dt><dd className="mt-1 break-words font-semibold text-[var(--theme-text)]">{invitation.project_name}</dd></div><div><dt className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--theme-muted)]">Role</dt><dd className="mt-1 text-[var(--theme-text-secondary)]">Client</dd></div><div><dt className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--theme-muted)]">Invitation expires</dt><dd className="mt-1 text-[var(--theme-text-secondary)]">{invitationExpiry(invitation.expires_at)}</dd></div></dl>;
}

export default function InvitationPage() {
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const [message, setMessage] = useState('');
  const [complete, setComplete] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    const url = new URL(window.location.href);
    const token = new URLSearchParams(url.hash.slice(1)).get('token') ?? url.searchParams.get('token');
    if (token !== null) { setInvitationToken(token); window.history.replaceState(window.history.state, '', url.pathname); }
    async function load() {
      try {
        const pendingToken = getInvitationToken();
        if (!pendingToken) throw new Error('Open the invitation link in your email to continue.');
        const details = await invitationRequest('inspect', { token: pendingToken }) as Invitation;
        let session: Account | null;
        try { session = await dashboardApi<Account>('/api/auth/me'); }
        catch (error) { if (!(error instanceof ApiError) || error.status !== 401) throw error; session = null; }
        if (active) { setAccount(session); setInvitation(details); setMessage(''); }
      } catch (error) { if (active) setMessage(error instanceof Error ? error.message : 'Invitation unavailable.'); }
    }
    void load();
    return () => { active = false; };
  }, [attempt]);

  useEffect(() => {
    const previous = document.title;
    const title = complete ? 'Invitation Accepted | ARVES' : !invitation && message ? (message.toLowerCase().includes('expired') ? 'Invitation Expired | ARVES' : 'Invalid Invitation | ARVES') : invitation && !account ? 'Client Registration | ARVES' : 'Accept Invitation | ARVES';
    document.title = title;
    return () => { document.title = previous; };
  }, [account, complete, invitation, message]);

  async function acceptExistingAccount() {
    if (accepting) return;
    setAccepting(true); setMessage('');
    try { await dashboardApi('/api/invitations/accept', { method: 'POST', body: { token: getInvitationToken() } }); clearInvitationToken(); setComplete(true); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Could not accept the invitation.'); }
    finally { setAccepting(false); }
  }

  if (complete) return <SignupAuthFrame brandName="ARVES"><header className="mb-4"><p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Client invitation</p><h1 className="text-[2rem] font-bold leading-[1.05] tracking-[-0.035em] text-slate-950 sm:text-[2.25rem]">Invitation accepted</h1><p className="mt-2 text-[0.9rem] leading-5 text-slate-700">You&apos;ve joined {invitation?.project_name} as a Client.</p></header><div className="space-y-3"><Link className="signup-submit-button inline-flex items-center justify-center" href={`/client/dashboard/projects/${invitation?.project_id}`}>Go to project</Link><Link className="block text-center text-sm font-semibold text-blue-700 underline" href="/client/dashboard/projects">My Projects</Link></div></SignupAuthFrame>;

  if (!invitation) return <SignupAuthFrame brandName="ARVES"><header className="mb-4"><p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Client invitation</p><h1 className="text-[2rem] font-bold leading-[1.05] tracking-[-0.035em] text-slate-950 sm:text-[2.25rem]">Client invitation</h1><p className="mt-2 text-[0.9rem] leading-5 text-slate-700" role={message ? 'alert' : 'status'}>{message || 'Checking invitation…'}</p></header>{message && <button className="font-semibold text-blue-700 underline" onClick={() => setAttempt((current) => current + 1)} type="button">Try again</button>}</SignupAuthFrame>;

  const matches = account?.role === 'CLIENT' && account.email.toLowerCase() === invitation.recipient_email.toLowerCase();
  if (account && !matches) return <SignupAuthFrame brandName="ARVES"><header className="mb-4"><p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Client invitation</p><h1 className="text-[2rem] font-bold leading-[1.05] tracking-[-0.035em] text-slate-950 sm:text-[2.25rem]">Switch account</h1><p className="mt-2 text-[0.9rem] leading-5 text-slate-700">Sign in with the Client account for {invitation.recipient_email}.</p></header><Link className="font-semibold text-blue-700 underline" href="/login?flow=invitation">Switch account</Link></SignupAuthFrame>;

  if (account && matches) return <SignupAuthFrame brandName="ARVES"><header className="mb-4"><p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Client invitation</p><h1 className="text-[2rem] font-bold leading-[1.05] tracking-[-0.035em] text-slate-950 sm:text-[2.25rem]">Join your project</h1><p className="mt-2 text-[0.9rem] leading-5 text-slate-700">{invitationDescription()}</p></header><InvitationDetails invitation={invitation} />{message && <p className="signup-error mt-4" role="alert">{message}</p>}<button aria-busy={accepting} className="signup-submit-button mt-5" disabled={accepting} onClick={() => void acceptExistingAccount()} type="button">{accepting ? 'Accepting invitation…' : 'Accept invitation'}</button></SignupAuthFrame>;

  return <SignupAuthFrame brandName="ARVES"><SignupForm emailAriaLabel="Invited email" emailHint="This email is linked to your invitation." confirmPasswordToggleLabel="password" emailReadOnly initialEmail={invitation.recipient_email} eyebrow="Client invitation" title="Create your Client account" description={<><p>{invitationDescription()}</p><InvitationDetails invitation={invitation} /></>} footer={<p className="mt-3 text-center text-sm text-slate-500"><Link className="font-semibold text-blue-700" href="/login?flow=invitation">Already registered? Sign in</Link></p>} onSubmit={async (values) => { try { await invitationRequest('register', { token: getInvitationToken(), full_name: values.fullName.trim(), password: values.password }); clearInvitationToken(); setComplete(true); return { success: true }; } catch (error) { return { message: error instanceof InvitationRequestError && error.status === 409 ? 'An account already exists for this email. Sign in to continue with your invitation.' : error instanceof Error ? error.message : 'Could not accept the invitation.' }; } }} submitLabel="Create account and accept invitation" submittingLabel="Accepting…" /> </SignupAuthFrame>;
}
