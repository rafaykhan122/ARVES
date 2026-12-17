'use client';
import { ReactNode, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ApiError, clearSessionAccessToken, dashboardApi } from '@/app/dashboard/api';

export function workspaceFor(role: unknown) {
  if (role === 'CLIENT') return '/client/dashboard';
  if (role === 'REQUIREMENTS_ENGINEER') return '/dashboard';
  throw new Error('Unsupported account role. Contact your project administrator.');
}

const PENDING_INVITATION_KEY = 'arves_pending_invitation_token';
export const invitationContext = { token: '' };
export function setInvitationToken(token: string) { invitationContext.token = token; sessionStorage.setItem(PENDING_INVITATION_KEY, token); }
export function getInvitationToken() { if (invitationContext.token) return invitationContext.token; const token = sessionStorage.getItem(PENDING_INVITATION_KEY) || ''; invitationContext.token = token; return token; }
export function clearInvitationToken() { invitationContext.token = ''; sessionStorage.removeItem(PENDING_INVITATION_KEY); }
export function returningToInvitation() {
  return Boolean(getInvitationToken()) && new URLSearchParams(location.search).get('flow') === 'invitation';
}

export function SessionEntry({ children, mode }: { children?: ReactNode; mode: 'login' | 'signup' | 'root' }) {
  const router = useRouter();
  const [allowed, setAllowed] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let current = true;
    async function inspect() {
      if (mode === 'login' && returningToInvitation()) { setAllowed(true); return; }
      try {
        const identity = await Promise.race([
          dashboardApi<{ role: string }>('/api/auth/me'),
          new Promise<never>((_, reject) => window.setTimeout(() => reject(new ApiError(0, 'Session verification timed out')), 8000)),
        ]);
        if (!current) return;
        const destination = workspaceFor(identity.role);
        router.replace(destination);
        if (mode === 'root') window.setTimeout(() => { if (current && window.location.pathname === '/') window.location.assign(destination); }, 1200);
      } catch (e) {
        if (!current) return;
        if (e instanceof ApiError && [401, 403].includes(e.status)) {
          clearSessionAccessToken();
          if (mode === 'root') router.replace('/login'); else setAllowed(true);
        } else setError('Session verification unavailable. Please try again.');
      }
    }
    void inspect();
    return () => { current = false; };
  }, [mode, router]);
  if (allowed) return children;
  return <main className="grid min-h-screen place-content-center bg-[var(--theme-page)] text-[var(--theme-text)]">
    {error ? <div role="alert">{error} <button onClick={() => location.reload()}>Try again</button></div> : <p role="status">Checking session…</p>}
  </main>;
}
