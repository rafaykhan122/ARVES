'use client';
import { ReactNode, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ApiError, clearSessionAccessToken, dashboardApi } from '@/app/dashboard/api';

export function workspaceFor(role: unknown) {
  if (role === 'CLIENT') return '/client/dashboard';
  if (role === 'REQUIREMENTS_ENGINEER') return '/dashboard';
  throw new Error('Unsupported account role. Contact your project administrator.');
}

// Only an in-memory invitation can select the fixed shared-login return path.
export const invitationContext = { token: '' };
export function returningToInvitation() {
  return Boolean(invitationContext.token) && new URLSearchParams(location.search).get('flow') === 'invitation';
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
        const identity = await dashboardApi<{ role: string }>('/api/auth/me');
        if (current) router.replace(workspaceFor(identity.role));
      } catch (e) {
        if (!current) return;
        if (e instanceof ApiError && [401, 403].includes(e.status)) {
          clearSessionAccessToken();
          if (mode === 'root') router.replace('/get-started'); else setAllowed(true);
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
