'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Resource, card, root, type Project } from '../../resources';
import ClientRequirementsIntake from '../../client-requirements-intake';
import ClientClarifications from '../../client-clarifications';
import ProjectActivityPanel from '../../../../dashboard/project-activity-panel';

export default function Details() {
  const { projectId } = useParams<{ projectId: string }>();
  return (
    <section className="w-full min-w-0 pb-8">
      <Link className="inline-flex items-center gap-2 text-sm font-semibold text-blue-300 hover:text-blue-200" href={root + '/projects'}><span aria-hidden="true">←</span> My Projects</Link>
      <Resource<Project> path={'/api/client/projects/' + encodeURIComponent(projectId)}>
        {(p) => (
          <div className="mt-6 space-y-5">
            <article className={`${card} overflow-hidden p-0`}>
              <div className="border-b border-white/[0.08] bg-gradient-to-br from-blue-600/[0.16] via-cyan-500/[0.05] to-transparent p-6 sm:p-8">
                <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-start">
                  <div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-300">Client project workspace</p><h1 className="mt-3 break-words text-3xl font-bold tracking-tight text-slate-100 sm:text-4xl">{p.name}</h1><p className="mt-3 max-w-3xl break-words text-sm leading-6 text-slate-400">{p.description || 'No description provided.'}</p></div>
                  <span className="w-fit shrink-0 rounded-full border border-blue-400/25 bg-blue-400/10 px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-blue-300">{p.status === 'on_hold' ? 'On hold' : p.status.replaceAll('_', ' ')}</span>
                </div>
              </div>
              <div className="grid gap-4 p-6 sm:grid-cols-3 sm:p-8">
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.035] p-4"><p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">Requirements Engineer</p><p className="mt-2 break-words text-sm font-semibold text-slate-200">{p.engineer}</p></div>
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.035] p-4"><p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">Membership</p><p className="mt-2 text-sm font-semibold text-emerald-300">Active Client membership</p><p className="mt-1 text-xs text-slate-500">Joined {new Date(p.joined_at).toLocaleDateString()}</p></div>
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.035] p-4"><p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">Project timeline</p><p className="mt-2 text-sm text-slate-300">Created {new Date(p.created_at).toLocaleDateString()}</p><p className="mt-1 text-xs text-slate-500">Updated {new Date(p.updated_at).toLocaleDateString()}</p></div>
              </div>
            </article>
            <nav aria-label="Project breadcrumb" className="rounded-xl border border-white/[0.08] bg-white/[0.035] px-5 py-4 text-sm text-slate-400"><Link className="font-semibold text-blue-300 hover:text-blue-200" href={root + '/projects'}>My Projects</Link><span className="mx-2 text-slate-600">/</span><span className="break-words text-slate-300">{p.name}</span></nav>
            <ClientRequirementsIntake projectId={p.id} />
            <ClientClarifications projectId={p.id} />
            <ProjectActivityPanel projectId={p.id} clientView />
          </div>
        )}
      </Resource>
    </section>
  );
}
