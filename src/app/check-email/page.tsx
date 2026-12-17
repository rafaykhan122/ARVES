'use client';

import Link from 'next/link';
import { Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import ThemeToggle from '@/components/theme-toggle';
import { apiBase } from '@/lib/api-base';

function MailCheckIcon() {
  return <svg aria-hidden="true" className="h-12 w-12" fill="none" viewBox="0 0 48 48"><rect height="28" rx="5" stroke="currentColor" strokeWidth="2.5" width="34" x="5" y="7" /><path d="m7 11 15 12L37 11" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" /><path d="m29 34 4 4 9-10" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" /></svg>;
}

function CheckEmailContent() {
  const email = useSyncExternalStore(() => () => undefined, () => sessionStorage.getItem('arves_pending_verification_email') || '', () => '');
  const delivery = useSyncExternalStore(() => () => undefined, () => sessionStorage.getItem('arves_verification_delivery') || '', () => '');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [resendAccepted, setResendAccepted] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const mounted = useRef(true);
  const requestInFlight = useRef(false);
  const hasEmail = Boolean(email);
  const failed = delivery === 'failed' && !resendAccepted;

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => {
    if (cooldownSeconds <= 0) return undefined;
    const timer = window.setInterval(() => setCooldownSeconds((current) => Math.max(0, current - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds]);

  async function resend() {
    if (!email || requestInFlight.current || cooldownSeconds > 0) return;
    requestInFlight.current = true;
    setLoading(true);
    setError('');
    setMessage('');
    try {
      const response = await fetch(`${apiBase()}/api/auth/resend-verification`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) });
      const body = await response.json().catch(() => null) as { message?: string; detail?: string; retry_after?: number } | null;
      if (!response.ok) {
        if (response.status === 429) {
          const retryAfter = Number(response.headers.get('Retry-After') || body?.retry_after || 0);
          if (mounted.current && Number.isFinite(retryAfter) && retryAfter > 0) setCooldownSeconds(Math.ceil(retryAfter));
          throw new Error(retryAfter > 0 ? `Please try again in ${Math.ceil(retryAfter)} seconds.` : 'Too many requests. Please try again later.');
        }
        throw new Error(body?.detail || 'We could not request another email right now.');
      }
      if (!mounted.current) return;
      setResendAccepted(true);
      setMessage('If your email still needs verification, check your inbox for a new link.');
    } catch (requestError) {
      if (mounted.current) setError(requestError instanceof Error ? requestError.message : 'We could not request another email right now.');
    } finally {
      requestInFlight.current = false;
      if (mounted.current) setLoading(false);
    }
  }

  return <main className="arves-auth relative flex min-h-screen items-center justify-center bg-[var(--theme-page)] px-4 py-6 font-['Segoe_UI_Variable','Segoe_UI',Arial,sans-serif] text-[var(--theme-text)]"><ThemeToggle className="absolute right-4 top-4 z-50 sm:right-6 sm:top-6" /><section aria-labelledby="check-email-heading" className="check-email-card w-full rounded-[1.5rem] border border-[var(--theme-border)] bg-[var(--theme-card)] p-6 text-center shadow-xl sm:p-9"><div className="mx-auto flex h-12 w-12 items-center justify-center text-[var(--theme-accent)]"><MailCheckIcon /></div>{!hasEmail ? <><h1 className="mt-6 text-3xl font-bold tracking-tight" id="check-email-heading">Check your email</h1><p className="mt-4 text-sm leading-6 text-[var(--theme-text-secondary)]">Your pending verification email is unavailable in this browser tab.</p><p className="mt-3 text-xs leading-5 text-[var(--theme-muted)]">Return to sign in and use verification recovery if you still need to verify your account.</p><Link className="mt-7 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[var(--theme-accent)] px-5 py-3 text-sm font-bold text-white transition hover:brightness-110 focus:outline-none focus:ring-2 focus:ring-[var(--theme-accent)] focus:ring-offset-2" href="/login">Sign in</Link></> : <><h1 className="mt-6 text-3xl font-bold tracking-tight" id="check-email-heading">{failed ? 'Verification email needs attention' : 'Check your email'}</h1>{failed ? <><p className="mt-4 text-sm leading-6 text-[var(--theme-text-secondary)]">We could not deliver the verification email to:</p><p className="mt-3 break-all rounded-xl border border-[var(--theme-border)] bg-[var(--theme-card-secondary)] px-4 py-3 text-sm font-semibold text-[var(--theme-text)]">{email}</p><p className="mt-3 text-xs leading-5 text-[var(--theme-muted)]">Use Resend email to try again.</p></> : <><p className="mt-4 text-sm leading-6 text-[var(--theme-text-secondary)]">We sent a verification link to:</p><p className="mt-3 break-all rounded-xl border border-[var(--theme-border)] bg-[var(--theme-card-secondary)] px-4 py-3 text-sm font-semibold text-[var(--theme-text)]">{email}</p><p className="mt-3 text-xs leading-5 text-[var(--theme-muted)]">The link expires in 24 hours.</p></>}{message && <p aria-live="polite" className="mt-5 text-sm text-[var(--theme-success)]" role="status">{message}</p>}{error && <p aria-live="assertive" className="mt-5 text-sm text-[var(--theme-error)]" role="alert">{error}</p>}<div className="mt-7 flex flex-col gap-3"><button aria-busy={loading} className="min-h-11 w-full rounded-xl bg-[var(--theme-accent)] px-5 py-3 text-sm font-bold text-white transition hover:brightness-110 focus:outline-none focus:ring-2 focus:ring-[var(--theme-accent)] focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60" disabled={loading || cooldownSeconds > 0} onClick={() => void resend()} type="button">{loading ? 'Sending…' : cooldownSeconds > 0 ? `Try again in ${cooldownSeconds}s` : 'Resend email'}</button><Link className="inline-flex min-h-11 items-center justify-center rounded-xl px-5 py-3 text-sm font-bold text-[var(--theme-accent)] transition hover:bg-[var(--theme-accent)]/10 focus:outline-none focus:ring-2 focus:ring-[var(--theme-accent)] focus:ring-offset-2" href="/login">Sign in</Link></div></>}</section><style>{`.arves-auth > .check-email-card { max-width: 480px; }`}</style></main>;
}

export default function CheckEmailPage() {
  return <Suspense fallback={<main className="min-h-screen bg-[var(--theme-page)]" />}><CheckEmailContent /></Suspense>;
}
