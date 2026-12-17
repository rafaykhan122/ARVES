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

function invitationDescription(invitation: Invitation) {
  return <>Join <strong>{invitation.project_name}</strong> as a Client. This invitation expires {new Date(invitation.expires_at).toLocaleString()}.</>;
}

export default function InvitationPage() {
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const [message, setMessage] = useState('');
  const [complete, setComplete] = useState(false);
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

  async function acceptExistingAccount() {
    try { await dashboardApi('/api/invitations/accept', { method: 'POST', body: { token: getInvitationToken() } }); clearInvitationToken(); setComplete(true); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Could not accept the invitation.'); }
  }

  if (complete) return <SignupAuthFrame><header className="mb-4"><p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Client invitation</p><h1 className="text-[2rem] font-bold leading-[1.05] tracking-[-0.035em] text-slate-950 sm:text-[2.25rem]">Invitation accepted</h1><p className="mt-2 text-[0.9rem] leading-5 text-slate-700">You have joined {invitation?.project_name} as a Client. Your project is available in My Projects.</p></header><Link className="font-semibold text-blue-700 underline" href={account ? `/client/dashboard/projects/${invitation?.project_id}` : '/login'}>{account ? 'Go to Project' : 'Sign in'}</Link></SignupAuthFrame>;

  if (!invitation) return <SignupAuthFrame><header className="mb-4"><p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Client invitation</p><h1 className="text-[2rem] font-bold leading-[1.05] tracking-[-0.035em] text-slate-950 sm:text-[2.25rem]">Client invitation</h1><p className="mt-2 text-[0.9rem] leading-5 text-slate-700" role={message ? 'alert' : 'status'}>{message || 'Checking invitation…'}</p></header>{message && <button className="font-semibold text-blue-700 underline" onClick={() => setAttempt((current) => current + 1)} type="button">Try again</button>}</SignupAuthFrame>;

  const matches = account?.role === 'CLIENT' && account.email.toLowerCase() === invitation.recipient_email.toLowerCase();
  if (account && !matches) return <SignupAuthFrame><header className="mb-4"><p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Client invitation</p><h1 className="text-[2rem] font-bold leading-[1.05] tracking-[-0.035em] text-slate-950 sm:text-[2.25rem]">Switch account</h1><p className="mt-2 text-[0.9rem] leading-5 text-slate-700">Sign in with the Client account for {invitation.recipient_email}.</p></header><Link className="font-semibold text-blue-700 underline" href="/login?flow=invitation">Switch account</Link></SignupAuthFrame>;

  if (account && matches) return <SignupAuthFrame><header className="mb-4"><p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Client invitation</p><h1 className="text-[2rem] font-bold leading-[1.05] tracking-[-0.035em] text-slate-950 sm:text-[2.25rem]">Join your project</h1><p className="mt-2 text-[0.9rem] leading-5 text-slate-700">{invitationDescription(invitation)}</p></header>{message && <p className="signup-error" role="alert">{message}</p>}<button className="signup-submit-button" onClick={() => void acceptExistingAccount()} type="button">Accept invitation</button></SignupAuthFrame>;

  return <SignupAuthFrame><SignupForm emailAriaLabel="Invited email" confirmPasswordToggleLabel="password" emailReadOnly initialEmail={invitation.recipient_email} eyebrow="Client invitation" title="Create your Client account" description={invitationDescription(invitation)} footer={<p className="mt-3 text-center text-sm text-slate-500"><Link className="font-semibold text-blue-700" href="/login?flow=invitation">Already registered? Sign in</Link></p>} onSubmit={async (values) => { try { await invitationRequest('register', { token: getInvitationToken(), full_name: values.fullName.trim(), password: values.password }); clearInvitationToken(); setComplete(true); return { success: true }; } catch (error) { return { message: error instanceof InvitationRequestError && error.status === 409 ? 'An account already exists for this email. Sign in to continue with your invitation.' : error instanceof Error ? error.message : 'Could not accept the invitation.' }; } }} submitLabel="Create account and accept invitation" submittingLabel="Accepting…" /> </SignupAuthFrame>;
}
