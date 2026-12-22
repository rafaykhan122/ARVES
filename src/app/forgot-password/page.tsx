'use client';
import { apiBase } from '@/lib/api-base';

import Link from 'next/link';
import { FormEvent, useEffect, useRef, useState } from 'react';
import ArvesMark from '@/components/arves-mark';
import ThemeToggle from '@/components/theme-toggle';

const GENERIC_MESSAGE = "If an account exists for this email, you'll receive a password reset link.";

function MailIcon() {
  return <svg aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24"><rect height="15" rx="2" width="18" x="3" y="4.5" /><path d="m4 6 8 6 8-6" /></svg>;
}

function ArrowLeftIcon() {
  return <svg aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24"><path d="m15 18-6-6 6-6M9 12h11" /></svg>;
}

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const confirmationRef = useRef<HTMLHeadingElement>(null);
  const mounted = useRef(true);
  const requestInFlight = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    if (message) confirmationRef.current?.focus();
  }, [message]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage('');
    setError('');
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Email address is required.');
      window.setTimeout(() => emailRef.current?.focus(), 0);
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(trimmedEmail)) {
      setError('Enter a valid email address.');
      window.setTimeout(() => emailRef.current?.focus(), 0);
      return;
    }

    if (requestInFlight.current) return;
    requestInFlight.current = true;
    setLoading(true);
    try {
      const response = await fetch(`${apiBase()}/api/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmedEmail }),
      });
      const body = await response.json().catch(() => null) as { message?: unknown; detail?: unknown } | null;
      if (!response.ok) {
        if (response.status === 429) throw new Error('Too many requests. Please wait a moment and try again.');
        throw new Error(typeof body?.detail === 'string' ? body.detail : 'We could not process the request. Please try again.');
      }
      if (mounted.current) setMessage(GENERIC_MESSAGE);
    } catch (requestError) {
      if (mounted.current) setError(requestError instanceof Error ? requestError.message : 'Unable to reach the recovery service. Please try again.');
    } finally {
      requestInFlight.current = false;
      if (mounted.current) setLoading(false);
    }
  }

  function tryAnotherEmail() {
    setMessage('');
    setError('');
    window.setTimeout(() => emailRef.current?.focus(), 0);
  }

  return (
    <main className="arves-auth forgot-page relative flex min-h-screen items-center justify-center overflow-x-hidden bg-[var(--theme-page)] px-4 py-6 font-['Segoe_UI_Variable',_'Segoe_UI',_Arial,_sans-serif] text-slate-900 sm:px-6">
      <ThemeToggle className="absolute right-4 top-4 z-50 sm:right-6 sm:top-6" />
      <div className="forgot-ambient pointer-events-none absolute inset-0" />
      <section aria-labelledby="forgot-password-heading" className="forgot-card relative w-full max-w-[468px] rounded-[1.15rem] border bg-white/95 p-6 sm:p-9">
        <div className="flex items-center gap-3"><ArvesMark className="h-10 w-10" /><span className="text-sm font-bold tracking-[0.11em] text-slate-900">ARVES</span></div>

        {!message ? <>
          <div className="mt-7"><h1 className="text-[1.85rem] font-bold leading-tight tracking-[-0.025em] text-slate-950" id="forgot-password-heading">Forgot your password?</h1><p className="mt-3 text-sm leading-6 text-slate-600">Enter your email to receive a password reset link.</p></div>
          <form className="mt-6 space-y-5" noValidate onSubmit={submit}><div><label className="mb-2 block text-sm font-semibold text-slate-800" htmlFor="recovery-email">Email address</label><input aria-describedby={error ? 'recovery-email-error' : undefined} aria-invalid={Boolean(error)} autoComplete="email" className={`w-full rounded-lg border bg-slate-50/80 px-4 py-3 text-sm text-slate-950 outline-none transition placeholder:text-slate-500 focus:ring-2 ${error ? 'border-red-400 focus:border-red-500 focus:ring-red-100' : 'border-slate-200 focus:border-blue-600 focus:ring-blue-200'}`} id="recovery-email" inputMode="email" onChange={(event) => { setEmail(event.target.value); if (error) setError(''); }} placeholder="you@example.com" ref={emailRef} type="email" value={email} /></div>{error && <div className="forgot-alert flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-sm" id="recovery-email-error" role="alert" aria-live="polite"><svg aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M12 8v4M12 16h.01" /></svg><span>{error}</span></div>}<button className="w-full rounded-lg bg-blue-700 px-4 py-3 text-sm font-semibold text-white shadow-[0_8px_18px_-14px_rgba(30,64,175,0.65)] transition-colors hover:bg-blue-800 active:bg-blue-900 focus:outline-none focus:ring-2 focus:ring-blue-200 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60" disabled={loading} type="submit">{loading ? 'Sending reset link…' : 'Send reset link'}</button></form>
        </> : <section aria-live="polite" className="forgot-confirmation mt-6" aria-labelledby="recovery-confirmation-heading"><div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600/10 text-blue-700"><MailIcon /></div><h1 className="mt-5 text-[1.85rem] font-bold leading-tight tracking-[-0.025em] text-slate-950" id="recovery-confirmation-heading" ref={confirmationRef} tabIndex={-1}>Check your email</h1><p className="mt-3 text-sm leading-6 text-slate-600">{message}</p><div className="mt-7 flex flex-col gap-3"><Link className="order-first inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-200" href="/login"><ArrowLeftIcon />Back to sign in</Link><button className="order-last inline-flex items-center justify-center rounded-lg px-4 py-2 text-sm font-semibold text-blue-700 transition hover:bg-blue-500/10 hover:text-blue-900 focus:outline-none focus:ring-2 focus:ring-blue-200" onClick={tryAnotherEmail} type="button">Try another email</button></div></section>}

        {!message && <Link className="mt-6 inline-flex w-full items-center justify-center gap-2 text-sm font-semibold text-blue-700 transition hover:text-blue-900 focus:outline-none focus:ring-2 focus:ring-blue-200" href="/login"><ArrowLeftIcon />Back to sign in</Link>}
      </section>
      <style>{` .forgot-page { scrollbar-gutter: stable; } .forgot-ambient { background: radial-gradient(circle at 15% 12%, rgba(37,99,235,0.07), transparent 32%), radial-gradient(circle at 85% 88%, rgba(14,116,144,0.05), transparent 32%); } .forgot-card { width: 100%; max-width: 468px !important; border-color: var(--theme-border); box-shadow: 0 18px 48px -34px rgba(15,23,42,0.3); } .arves-auth .forgot-card .forgot-confirmation { padding: 0 !important; border: 0 !important; background: transparent !important; } .forgot-alert { border-color: color-mix(in srgb, var(--theme-error) 35%, var(--theme-border)); background: color-mix(in srgb, var(--theme-error) 8%, var(--theme-card)); color: var(--theme-error); } html[data-theme='dark'] .forgot-card { background: var(--theme-card); box-shadow: 0 20px 48px -36px rgba(2,6,23,0.72); } html[data-theme='dark'] .forgot-card input { border-color: rgba(148,163,184,0.32); background: var(--theme-input); color: var(--theme-text); } html[data-theme='dark'] .forgot-card input::placeholder { color: #cbd5e1; } html[data-theme='dark'] .forgot-page .text-slate-950, html[data-theme='dark'] .forgot-page .text-slate-900, html[data-theme='dark'] .forgot-page .text-slate-800 { color: var(--theme-text) !important; } html[data-theme='dark'] .forgot-page .text-slate-700, html[data-theme='dark'] .forgot-page .text-slate-600 { color: var(--theme-text-secondary) !important; } `}</style>
    </main>
  );
}
