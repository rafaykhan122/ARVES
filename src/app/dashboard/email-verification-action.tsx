'use client';

import { useEffect, useState } from 'react';
import { dashboardApi } from './api';

export default function EmailVerificationAction() {
  const [status, setStatus] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  useEffect(() => { void dashboardApi<{ email: string; email_verification_status: string }>('/api/profile/me').then((profile) => { setEmail(profile.email); setStatus(profile.email_verification_status); }).catch(() => undefined); }, []);
  if (status !== 'legacy') return null;
  async function resend() { setLoading(true); setMessage(''); sessionStorage.setItem('arves_pending_verification_email', email); sessionStorage.setItem('arves_verification_delivery', 'accepted'); try { await dashboardApi('/api/auth/resend-verification', { method: 'POST', body: { email } }); setMessage('Verification request accepted. Check your email or try again later.'); } catch { setMessage('We could not request verification right now. Please try again.'); } finally { setLoading(false); } }
  return <div className="mt-4 rounded-xl border border-blue-400/30 bg-blue-500/[0.08] p-4"><div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><h3 className="text-sm font-semibold text-slate-200">Verify your email address</h3><p className="mt-1 text-xs text-slate-400">Your legacy account can be verified without changing your existing access.</p></div><button className="rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-60" disabled={loading} onClick={() => void resend()} type="button">{loading ? 'Sending…' : 'Send verification email'}</button></div>{message && <p className="mt-3 text-xs text-slate-300" role="status">{message}</p>}</div>;
}
