'use client';
import { apiBase } from '@/lib/api-base';

import Link from 'next/link';
import { FormEvent, Suspense, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import ArvesMark from '@/components/arves-mark';
import ThemeToggle from '@/components/theme-toggle';

const requirements = [
  ['length', '8+ characters', (value: string) => value.length >= 8],
  ['upper', 'Uppercase letter', (value: string) => /[A-Z]/.test(value)],
  ['lower', 'Lowercase letter', (value: string) => /[a-z]/.test(value)],
  ['number', 'Number', (value: string) => /\d/.test(value)],
  ['special', 'Special character', (value: string) => /[^A-Za-z0-9]/.test(value)],
] as const;

function CheckIcon({ met }: { met: boolean }) {
  return <span aria-hidden="true" className={`reset-rule-icon ${met ? 'reset-rule-met' : ''}`}>{met ? '✓' : '○'}</span>;
}

function SuccessIcon() {
  return <svg aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="m8 12 2.5 2.5L16 9" /></svg>;
}

function WarningIcon() {
  return <svg aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24"><path d="m12 3 9 17H3L12 3Z" /><path d="M12 9v4M12 16h.01" /></svg>;
}

function ResetPasswordForm() {
  const params = useSearchParams();
  const tokenFromUrl = params.get('token') || '';
  const [token] = useState(tokenFromUrl);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (tokenFromUrl) {
      if (typeof window !== 'undefined') window.history.replaceState({}, '', '/reset-password');
    }
  }, [tokenFromUrl]);

  const passwordRules = requirements.map(([, label, test]) => ({ label, met: test(password) }));
  const invalidLink = !token || error === 'This reset link is invalid or expired.';

  useEffect(() => {
    if (success || invalidLink) headingRef.current?.focus();
  }, [invalidLink, success]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (!token) {
      setError('This reset link is missing or invalid.');
      return;
    }
    if (passwordRules.some((rule) => !rule.met)) {
      setError('Use 8+ characters with uppercase, lowercase, number, and special character.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`${apiBase()}/api/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, new_password: password }),
      });
      await response.json().catch(() => null);
      if (!response.ok) {
        if (response.status === 429) throw new Error('Too many requests. Please wait a moment and try again.');
        if (response.status === 400 || response.status === 422) throw new Error('This reset link is invalid or expired.');
        throw new Error('We could not reset your password. Please try again.');
      }
      setPassword('');
      setConfirm('');
      setSuccess(true);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to reset your password. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="arves-auth reset-page relative flex min-h-screen items-center justify-center overflow-x-hidden bg-[var(--theme-page)] px-4 py-6 font-['Segoe_UI_Variable',_'Segoe_UI',_Arial,_sans-serif] text-slate-900 sm:px-6">
      <ThemeToggle className="absolute right-4 top-4 z-50 sm:right-6 sm:top-6" />
      <div className="reset-ambient pointer-events-none absolute inset-0" />
      <section aria-labelledby="reset-heading" className="reset-card relative w-full max-w-[468px] rounded-[1.15rem] border bg-white/95 p-6 sm:p-9">
        <div className="flex items-center gap-3"><ArvesMark className="h-10 w-10" /><span className="text-sm font-bold tracking-[0.11em] text-slate-900">ARVES PLATFORM</span></div>

        {success ? <div className="reset-state mt-6" aria-live="polite"><div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600"><SuccessIcon /></div><h1 className="mt-5 text-[1.85rem] font-bold leading-tight tracking-[-0.025em] text-slate-950" id="reset-heading" ref={headingRef} tabIndex={-1}>Password reset successful</h1><p className="mt-3 text-sm leading-6 text-slate-600">Your password has been updated. You can now sign in with your new password.</p><Link className="mt-7 inline-flex w-full items-center justify-center rounded-lg bg-blue-700 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-200" href="/login">Back to sign in</Link></div> : invalidLink ? <div className="reset-state mt-6" aria-live="polite"><div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600"><WarningIcon /></div><h1 className="mt-5 text-[1.85rem] font-bold leading-tight tracking-[-0.025em] text-slate-950" id="reset-heading" ref={headingRef} tabIndex={-1}>Reset link unavailable</h1><p className="mt-3 text-sm leading-6 text-slate-600">This reset link is missing, invalid, or expired. Request a new link to continue.</p><Link className="mt-7 inline-flex w-full items-center justify-center rounded-lg bg-blue-700 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-200" href="/forgot-password">Request a new reset link</Link><Link className="mt-4 inline-flex w-full items-center justify-center px-4 py-2 text-sm font-semibold text-blue-700 transition hover:text-blue-900 focus:outline-none focus:ring-2 focus:ring-blue-200" href="/login">Back to sign in</Link></div> : <>
          <div className="mt-6"><p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Account recovery</p><h1 className="mt-2 text-[1.85rem] font-bold leading-tight tracking-[-0.025em] text-slate-950" id="reset-heading" ref={headingRef} tabIndex={-1}>Reset your password</h1><p className="mt-3 text-sm leading-6 text-slate-600">Create a new password to securely access your ARVES workspace.</p></div>
          <form className="mt-7 space-y-5" noValidate onSubmit={submit}><div><label className="mb-2 block text-sm font-semibold text-slate-800" htmlFor="reset-password">New password</label><div className="relative"><input aria-describedby={error ? 'reset-error' : 'password-requirements'} aria-invalid={Boolean(error)} autoComplete="new-password" className="w-full rounded-lg border bg-slate-50/80 px-4 py-3 pr-20 text-sm text-slate-950 outline-none transition placeholder:text-slate-500 focus:border-blue-600 focus:ring-2 focus:ring-blue-200" id="reset-password" onChange={(event) => setPassword(event.target.value)} type={showPassword ? 'text' : 'password'} value={password} /><button aria-label={showPassword ? 'Hide new password' : 'Show new password'} className="absolute inset-y-0 right-0 z-10 rounded-lg px-4 text-sm font-semibold text-slate-600 hover:text-slate-950 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-200" onClick={() => setShowPassword((value) => !value)} type="button">{showPassword ? 'Hide' : 'Show'}</button></div></div><div className="reset-requirements" id="password-requirements" aria-label="Password requirements">{passwordRules.map((rule) => <div className={`reset-rule ${rule.met ? 'reset-rule-met' : ''}`} key={rule.label}><CheckIcon met={rule.met} />{rule.label}</div>)}</div><div><label className="mb-2 block text-sm font-semibold text-slate-800" htmlFor="reset-confirm">Confirm new password</label><div className="relative"><input aria-describedby={error ? 'reset-error' : undefined} aria-invalid={Boolean(error)} autoComplete="new-password" className="w-full rounded-lg border bg-slate-50/80 px-4 py-3 pr-20 text-sm text-slate-950 outline-none transition placeholder:text-slate-500 focus:border-blue-600 focus:ring-2 focus:ring-blue-200" id="reset-confirm" onChange={(event) => setConfirm(event.target.value)} type={showConfirm ? 'text' : 'password'} value={confirm} /><button aria-label={showConfirm ? 'Hide confirmed password' : 'Show confirmed password'} className="absolute inset-y-0 right-0 z-10 rounded-lg px-4 text-sm font-semibold text-slate-600 hover:text-slate-950 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-200" onClick={() => setShowConfirm((value) => !value)} type="button">{showConfirm ? 'Hide' : 'Show'}</button></div></div>{error && <div className="reset-alert flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-sm" id="reset-error" role="alert" aria-live="polite"><WarningIcon /><span>{error}</span></div>}<button className="w-full rounded-lg bg-blue-700 px-4 py-3 text-sm font-semibold text-white shadow-[0_8px_18px_-14px_rgba(30,64,175,0.65)] transition hover:bg-blue-800 active:bg-blue-900 focus:outline-none focus:ring-2 focus:ring-blue-200 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60" disabled={loading} type="submit">{loading ? 'Resetting password…' : 'Reset password'}</button></form>
          <Link className="mt-6 inline-flex w-full items-center justify-center text-sm font-semibold text-blue-700 transition hover:text-blue-900 focus:outline-none focus:ring-2 focus:ring-blue-200" href="/login">Back to sign in</Link>
        </>}
      </section>
      <style>{` .reset-page { scrollbar-gutter: stable; } .reset-ambient { background: radial-gradient(circle at 15% 12%, rgba(37,99,235,0.07), transparent 32%), radial-gradient(circle at 85% 88%, rgba(14,116,144,0.05), transparent 32%); } .reset-card { width: 100%; max-width: 468px !important; border-color: var(--theme-border); box-shadow: 0 18px 48px -34px rgba(15,23,42,0.3); } .reset-state { padding: 0 !important; } .reset-requirements { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: .5rem .75rem; border: 1px solid var(--theme-border); border-radius: .65rem; background: var(--theme-card-secondary); padding: .7rem .75rem; color: var(--theme-muted); font-size: .75rem; line-height: 1rem; } .reset-rule { display: flex; min-width: 0; align-items: center; gap: .4rem; white-space: nowrap; } .reset-rule-icon { width: 1rem; flex: 0 0 1rem; text-align: center; color: var(--theme-muted); } .reset-rule-met { color: var(--theme-success); } .reset-alert { border-color: color-mix(in srgb, var(--theme-error) 35%, var(--theme-border)); background: color-mix(in srgb, var(--theme-error) 8%, var(--theme-card)); color: var(--theme-error); } html[data-theme='dark'] .reset-card { background: var(--theme-card); box-shadow: 0 20px 48px -36px rgba(2,6,23,0.72); } html[data-theme='dark'] .reset-card input { border-color: rgba(148,163,184,0.32); background: var(--theme-input); color: var(--theme-text); } html[data-theme='dark'] .reset-card input::placeholder { color: #cbd5e1; } html[data-theme='dark'] .reset-page .text-slate-950, html[data-theme='dark'] .reset-page .text-slate-900, html[data-theme='dark'] .reset-page .text-slate-800 { color: var(--theme-text) !important; } html[data-theme='dark'] .reset-page .text-slate-700, html[data-theme='dark'] .reset-page .text-slate-600 { color: var(--theme-text-secondary) !important; } @media (max-width: 420px) { .reset-requirements { grid-template-columns: 1fr; } } `}</style>
    </main>
  );
}

export default function ResetPasswordPage() {
  return <Suspense fallback={<main className="arves-auth flex min-h-screen items-center justify-center bg-[var(--theme-page)] px-4 text-[var(--theme-text)]"><p>Loading secure reset form…</p></main>}><ResetPasswordForm /></Suspense>;
}
