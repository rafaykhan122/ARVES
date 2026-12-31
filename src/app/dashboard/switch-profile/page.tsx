'use client';
import { withWorkspaceAccess } from '@/components/workspace-access';
import { apiBase } from '@/lib/api-base';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import { workspaceFor } from '@/components/role-routing';
import { useRouter } from 'next/navigation';
import { ApiError, clearSessionAccessToken, dashboardApi, setSessionAccessToken } from '../api';
import { readSavedAccounts, saveAuthenticatedAccount, type SavedAccount } from '../account-store';
import type { UserProfile } from '../dashboard-types';
import { tabSessionHeaders } from '@/lib/tab-session';

type LoginResponse = UserProfile & { access_token: string; token_type: string };

function initials(name: string) {
  return name.split(' ').filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
}

function SwitchProfilePage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [accounts, setAccounts] = useState<SavedAccount[]>([]);
  const [selectedAccount, setSelectedAccount] = useState<SavedAccount | null>(null);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(true);
  const [switching, setSwitching] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    async function loadAccounts() {
      try {
        const profile = await dashboardApi<UserProfile>('/api/auth/me');
        if (cancelled) return;
        setCurrentUser(profile);
        saveAuthenticatedAccount(profile);
        setAccounts(readSavedAccounts());
      } catch (requestError) {
        if (!cancelled && requestError instanceof ApiError && (requestError.status === 401 || requestError.status === 403)) {
          clearSessionAccessToken();
          router.replace('/login');
        } else if (!cancelled) setError('We could not load the accounts available on this device.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void loadAccounts();
    return () => { cancelled = true; };
  }, [router]);

  const otherAccounts = useMemo(() => accounts.filter((account) => account.user_id !== currentUser?.user_id), [accounts, currentUser]);

  function selectAccount(account: SavedAccount) {
    setSelectedAccount(account);
    setPassword('');
    setError('');
  }

  async function handleSwitch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedAccount || !password) {
      setError('Enter the selected account password to continue.');
      return;
    }
    setSwitching(true);
    setError('');
    try {
      const response = await fetch(`${apiBase()}/api/auth/login`, { method: 'POST', credentials: 'include', headers: tabSessionHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ email: selectedAccount.email, password, remember_me: false }) });
      const responseBody = await response.json().catch(() => null) as Partial<LoginResponse> | null;
      if (response.status === 200 && typeof responseBody?.access_token === 'string' && typeof responseBody.user_id === 'string' && typeof responseBody.full_name === 'string' && typeof responseBody.email === 'string' && typeof responseBody.role === 'string') {
        setSessionAccessToken(responseBody.access_token);
        saveAuthenticatedAccount({ user_id: responseBody.user_id, full_name: responseBody.full_name, email: responseBody.email, role: responseBody.role });
        setPassword('');
        window.dispatchEvent(new Event('arves-account-changed'));
        router.replace(workspaceFor(responseBody.role));
        return;
      }
      setError(response.status === 403 ? 'That account is inactive.' : 'The selected account password was not accepted.');
    } catch {
      setError('Unable to reach the login service. Check your connection and try again.');
    } finally {
      setSwitching(false);
    }
  }

  if (loading) return <div className="mx-auto max-w-3xl animate-pulse space-y-5"><div className="h-10 w-56 rounded-xl bg-white/[0.06]" /><div className="h-48 rounded-2xl bg-white/[0.06]" /></div>;

  return <div className="mx-auto w-full max-w-2xl"><h1 className="dashboard-page-title">Switch Profile</h1><p className="mt-2 max-w-xl text-sm leading-6 text-slate-500">Securely switch between accounts authenticated on this device.</p><section className="mt-6 rounded-xl border border-white/[0.08] bg-white/[0.045] p-4 shadow-sm sm:p-5"><h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Available accounts</h2>{currentUser && <div className="mt-4 flex items-center gap-3 rounded-lg border border-blue-400/30 bg-blue-500/[0.08] p-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-600 text-sm font-bold text-white">{initials(currentUser.full_name)}</span><div className="min-w-0 flex-1"><p className="break-words text-sm font-semibold text-slate-900 dark:text-slate-100">{currentUser.full_name}</p><p className="break-all text-xs text-slate-500">{currentUser.email}</p></div><span className="shrink-0 rounded-full border border-blue-400/30 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-blue-300">Current account</span></div>}{!otherAccounts.length && <p className="mt-4 rounded-lg border border-dashed border-white/[0.12] p-4 text-sm leading-6 text-slate-500">No other authenticated accounts are saved on this device.</p>}{otherAccounts.length > 0 && <div className="mt-4 space-y-2">{otherAccounts.map((account) => <button className="flex w-full items-center gap-3 rounded-lg border border-white/[0.08] bg-white/[0.025] p-3 text-left transition hover:border-blue-400/30 hover:bg-blue-500/[0.06]" key={account.user_id} onClick={() => selectAccount(account)} type="button"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-cyan-400 text-sm font-bold text-white">{initials(account.full_name)}</span><span className="min-w-0 flex-1"><span className="block break-words text-sm font-semibold text-slate-900 dark:text-slate-100">{account.full_name}</span><span className="block break-all text-xs text-slate-500">{account.email}</span></span><span className="text-xs font-semibold text-blue-300">Switch</span></button>)}</div>}{selectedAccount && <form className="mt-5 rounded-lg border border-blue-400/30 bg-blue-500/[0.06] p-4" onSubmit={handleSwitch}><div className="flex items-start justify-between gap-4"><div><h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Reauthenticate selected account</h3><p className="mt-1 text-xs text-slate-500">Password is sent only to the existing login endpoint and never stored.</p></div><button aria-label="Cancel account switch" className="text-sm text-slate-500 hover:text-blue-300" onClick={() => { setSelectedAccount(null); setPassword(''); setError(''); }} type="button">Cancel</button></div><div className="mt-4"><label className="mb-1.5 block text-sm font-semibold text-slate-200" htmlFor="switch-profile-password">Password</label><div className="relative"><input autoComplete="current-password" className="w-full rounded-lg border px-3.5 py-2.5 pr-20 text-sm outline-none" id="switch-profile-password" onChange={(event) => setPassword(event.target.value)} type={showPassword ? 'text' : 'password'} value={password} /><button aria-label={showPassword ? 'Hide password' : 'Show password'} className="absolute inset-y-0 right-0 px-4 text-xs font-semibold text-slate-400 hover:text-blue-300" onClick={() => setShowPassword((visible) => !visible)} type="button">{showPassword ? 'Hide' : 'Show'}</button></div></div>{error && <p className="mt-3 text-sm text-red-300" role="alert">{error}</p>}<button className="mt-4 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60" disabled={switching} type="submit">{switching ? 'Switching...' : 'Authenticate and Switch'}</button></form>}{error && !selectedAccount && <p className="mt-4 text-sm text-red-300" role="alert">{error}</p>}</section></div>;
}

export default withWorkspaceAccess(SwitchProfilePage);
