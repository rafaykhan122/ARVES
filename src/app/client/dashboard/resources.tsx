'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { dashboardApi, ApiError } from '../../dashboard/api';
import { useCollaborationPolling } from '@/lib/use-collaboration-polling';

export const root = '/client/dashboard';
export const card =
  'min-w-0 break-words rounded-2xl border border-white/[0.08] bg-white/[0.045] p-5 shadow-sm';
export type Project = {
  id: string;
  name: string;
  description: string | null;
  status: string;
  engineer: string;
  joined_at: string;
  created_at: string;
  updated_at: string;
};
export function Resource<T>({
  path,
  children,
}: {
  path: string;
  children: (data: T) => ReactNode;
}) {
  const [result, setResult] = useState<{
    path: string;
    data?: T;
    error?: string;
  }>();
  const [attempt, retry] = useState(0);
  const requestId = useRef(0);
  async function load(background = false) {
    const current = ++requestId.current;
    try {
      const data = await dashboardApi<T>(path);
      if (current === requestId.current) setResult({ path, data });
    } catch (e) {
      if (current === requestId.current && (!background || !result?.data)) setResult({ path, error: e instanceof ApiError && e.status === 404 ? 'Project unavailable.' : 'Unable to load workspace data.' });
    }
  }
  useEffect(() => { const timer = window.setTimeout(() => { void load(); }, 0); return () => window.clearTimeout(timer); }, [path, attempt]); // eslint-disable-line react-hooks/exhaustive-deps
  useCollaborationPolling(() => load(true), { dependencyKey: path, intervalMs: 8000 });
  if (result?.path !== path) return <p role="status">Loading…</p>;
  if (result.error)
    return (
      <p role="alert">
        {result.error}{' '}
        <button
          onClick={() => {
            setResult(undefined);
            retry((n) => n + 1);
          }}
        >
          Try again
        </button>
      </p>
    );
  return children(result.data!);
}
export function ProjectCard({ project: p }: { project: Project }) {
  const status = p.status === 'on_hold' ? 'On hold' : p.status.replaceAll('_', ' ').replace(/\b\w/g, (character) => character.toUpperCase());
  const statusClass = p.status === 'completed' ? 'border-emerald-400/25 bg-emerald-400/10 text-emerald-300' : p.status === 'on_hold' ? 'border-amber-400/25 bg-amber-400/10 text-amber-300' : 'border-blue-400/25 bg-blue-400/10 text-blue-300';
  return (
    <article className={`${card} flex h-full flex-col transition hover:-translate-y-0.5 hover:border-blue-400/30 hover:shadow-lg`}>
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3"><span className="dashboard-record-icon shrink-0 text-blue-300"><svg aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24"><path d="M4 7.5h16M5.5 4h13l1.5 3.5v12.5H4V7.5L5.5 4Z" /><path d="M8 11h8M8 15h5" /></svg></span><div className="min-w-0"><h3 className="break-words text-base font-semibold text-slate-100">{p.name}</h3><p className="mt-1 text-xs text-slate-500">Joined {new Date(p.joined_at).toLocaleDateString()}</p></div></div>
        <span className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide ${statusClass}`}>{status}</span>
      </div>
      <p className="mt-5 min-h-10 break-words text-sm leading-6 text-slate-400">{p.description || 'No description provided.'}</p>
      <div className="mt-5 flex items-center justify-between gap-3 border-t border-white/[0.08] pt-4"><p className="min-w-0 truncate text-xs text-slate-500">Requirements Engineer: <span className="text-slate-300">{p.engineer}</span></p><Link className="shrink-0 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-blue-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400" href={root + '/projects/' + p.id}>Open project <span aria-hidden="true">→</span></Link></div>
    </article>
  );
}
