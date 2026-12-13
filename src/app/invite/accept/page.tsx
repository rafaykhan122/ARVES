'use client';
import { apiBase } from '@/lib/api-base';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import ArvesMark from '@/components/arves-mark';
import ThemeToggle from '@/components/theme-toggle';
import { ApiError, dashboardApi } from '../../dashboard/api';

// Tab memory only, including across client-side navigation through shared Login.
// A reload intentionally requires reopening the original email.
import { invitationContext } from '@/components/role-routing';
type Invitation = { project_name: string; recipient_email: string; expires_at: string };
type Account = { email: string; role: string };
const field = 'mt-2 w-full rounded-xl border border-[var(--theme-border)] bg-[var(--theme-input)] px-4 py-3';
const button = 'rounded-xl bg-blue-700 px-4 py-3 font-semibold text-white disabled:opacity-60';

async function invitationRequest(path: string, body: object) {
  const response = await fetch(`${apiBase()}/api/invitations/${path}`, {
    method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(typeof result.detail === 'string' ? result.detail : 'Check the name and password requirements and try again.');
  return result;
}

export default function InvitationPage() {
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [complete, setComplete] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    const url = new URL(window.location.href);
    const token = new URLSearchParams(url.hash.slice(1)).get('token') ?? url.searchParams.get('token');
    if (token !== null) {
      invitationContext.token = token;
      window.history.replaceState(window.history.state, '', url.pathname);
    }
    async function load() {
      try {
        if (!invitationContext.token) throw new Error('Open the invitation link in your email to continue.');
        const details = await invitationRequest('inspect', { token: invitationContext.token });
        let session: Account | null;
        try { session = await dashboardApi<Account>('/api/auth/me'); }
        catch (error) { if (!(error instanceof ApiError) || error.status !== 401) throw error; session = null; }
        if (active) { setAccount(session); setInvitation(details); setMessage(''); }
      } catch (error) { if (active) setMessage(error instanceof Error ? error.message : 'Invitation unavailable.'); }
    }
    void load();
    return () => { active = false; };
  }, [attempt]);

  async function accept(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    if (!account && form.get('password') !== form.get('confirmation')) {
      setMessage('Passwords do not match.'); return;
    }
    setMessage(''); setBusy(true);
    try {
      if (account) await dashboardApi('/api/invitations/accept', { method: 'POST', body: { token: invitationContext.token } });
      else await invitationRequest('register', { token: invitationContext.token, full_name: form.get('name'), password: form.get('password') });
      invitationContext.token = ''; setComplete(true);
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not accept the invitation.'); }
    finally { setBusy(false); }
  }

  const matches = account?.role === 'CLIENT' && account.email.toLowerCase() === invitation?.recipient_email;
  return <main className="arves-auth flex min-h-screen items-center justify-center bg-[var(--theme-page)] px-4 py-12 text-[var(--theme-text)]">
    <ThemeToggle className="absolute right-4 top-4" />
    <section className="w-full max-w-[480px] space-y-5 rounded-3xl border border-[var(--theme-border)] bg-[var(--theme-card)] p-7 shadow-xl">
      <ArvesMark className="h-12 w-12" />
      <h1 className="text-2xl font-bold">{complete ? 'Invitation accepted' : 'Client invitation'}</h1>
      {complete ? <><p>You have joined {invitation?.project_name} as a Client. Your project is available in My Projects.</p><Link className="underline" href={account ? '/client/dashboard' : '/login'}>{account ? 'Continue' : 'Sign in'}</Link></> : <>
        {!invitation && !message && <p role="status">Checking invitation…</p>}
        {message && <p role="alert">{message}</p>}
        {!invitation && message && <button type="button" onClick={() => setAttempt(attempt + 1)}>Try again</button>}
        {invitation && <><p>Join <strong>{invitation.project_name}</strong> as a Client. This invitation expires {new Date(invitation.expires_at).toLocaleString()}.</p>
          {account && !matches ? <><p>Sign in with the Client account for {invitation.recipient_email}.</p><Link className="underline" href="/login?flow=invitation">Switch account</Link></> :
            <form className="space-y-4" onSubmit={accept}>
              <label className="block">Invited email<input className={field} readOnly value={invitation.recipient_email} type="email" /></label>
              {!account && <>
                <Link className="block underline" href="/login?flow=invitation">Already registered? Sign in</Link>
                <label className="block">Full name<input className={field} name="name" autoComplete="name" minLength={2} maxLength={100} required /></label>
                <label className="block">Password<input className={field} type="password" name="password" autoComplete="new-password" minLength={8} maxLength={128} required aria-describedby="password-policy" /></label>
                <p id="password-policy" className="text-sm">Use at least 8 characters with uppercase, lowercase, a number and a special character.</p>
                <label className="block">Confirm password<input className={field} type="password" name="confirmation" autoComplete="new-password" required /></label>
              </>}
              <button type="submit" className={button} disabled={busy}>{busy ? 'Accepting…' : account ? 'Accept invitation' : 'Create account and accept invitation'}</button>
            </form>}
        </>}
      </>}
    </section>
  </main>;
}
