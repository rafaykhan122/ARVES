'use client';
import { apiBase } from '@/lib/api-base';

import Link from 'next/link';
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import ArvesMark from '@/components/arves-mark';
import ThemeToggle from '@/components/theme-toggle';

function VerifyEmailContent() {
  const params = useSearchParams();
  const [token] = useState(() => params.get('token') || '');
  const [state, setState] = useState<'checking' | 'ready' | 'success' | 'error'>('checking');
  const [message, setMessage] = useState('');
  useEffect(() => { if (!token) return; window.history.replaceState({}, '', '/verify-email'); fetch(`${apiBase()}/api/auth/verify-email?token=${encodeURIComponent(token)}`).then(async (response) => { const body = await response.json().catch(() => null) as { message?: string; detail?: string } | null; if (!response.ok) throw new Error(body?.detail || 'Invalid or expired email verification link'); setMessage(body?.message || 'Email verification is ready.'); setState('ready'); }).catch((error) => { setMessage(error instanceof Error ? error.message : 'Invalid or expired email verification link'); setState('error'); }); }, [token]);
  async function confirm() { setState('checking'); try { const response = await fetch(`${apiBase()}/api/auth/verify-email/confirm`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) }); const body = await response.json().catch(() => null) as { message?: string; detail?: string } | null; if (!response.ok) throw new Error(body?.detail || 'Invalid or expired email verification link'); setMessage(body?.message || 'Email verified successfully. You can now sign in.'); setState('success'); } catch (error) { setMessage(error instanceof Error ? error.message : 'Invalid or expired email verification link'); setState('error'); } }
  const displayState = token ? state : 'error';
  const displayMessage = token ? message : 'This verification link is missing or invalid.';
  const heading = displayState === 'success' ? 'Email verified' : displayState === 'error' ? 'Verification link unavailable' : displayState === 'ready' ? 'Confirm your email' : 'Checking verification link';
  return <main className="arves-auth relative flex min-h-screen items-center justify-center bg-[var(--theme-page)] px-4 py-6 font-['Segoe_UI_Variable','Segoe_UI',Arial,sans-serif] text-[var(--theme-text)]"><ThemeToggle className="absolute right-4 top-4 z-50" /><section className="w-full max-w-[520px] rounded-[1.5rem] border border-[var(--theme-border)] bg-[var(--theme-card)] p-7 text-center shadow-xl sm:p-10"><ArvesMark className="mx-auto h-12 w-12" /><p className="mt-7 text-xs font-bold uppercase tracking-[0.16em] text-[var(--theme-accent)]">Email verification</p><h1 className="mt-3 text-3xl font-bold tracking-tight">{heading}</h1><p className={`mt-4 text-sm leading-6 ${displayState === 'error' ? 'text-[var(--theme-error)]' : 'text-[var(--theme-text-secondary)]'}`} role={displayState === 'error' ? 'alert' : undefined}>{displayMessage}</p>{displayState === 'ready' && <button className="mt-7 min-h-11 rounded-xl bg-[var(--theme-accent)] px-6 py-3 text-sm font-bold text-white" onClick={() => void confirm()} type="button">Confirm email verification</button>}{(displayState === 'success' || displayState === 'error') && <div className="mt-7 flex justify-center gap-3"><Link className="rounded-xl bg-[var(--theme-accent)] px-5 py-3 text-sm font-bold text-white" href="/login">Go to sign in</Link><Link className="rounded-xl border border-[var(--theme-border)] px-5 py-3 text-sm font-bold text-[var(--theme-text-secondary)]" href="/get-started">Back to onboarding</Link></div>}</section></main>;
}

export default function VerifyEmailPage() { return <Suspense fallback={<main className="min-h-screen bg-[var(--theme-page)]" />}><VerifyEmailContent /></Suspense>; }
