'use client';
import { useState } from 'react';
import { Resource, ProjectCard, type Project } from '../resources';
export default function Projects() {
  const [search, setSearch] = useState(''),
    [status, setStatus] = useState('');
  return (
    <section className="w-full min-w-0 pb-8">
      <header className="mb-8"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-300">Workspace</p><h1 className="dashboard-page-title mt-2">My Projects</h1><p className="dashboard-section-description mt-2 max-w-2xl">Browse the projects you have joined and open an authorized workspace.</p></header>
      <div className="mb-6 rounded-2xl border border-white/[0.08] bg-white/[0.045] p-4 shadow-sm sm:p-5"><div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_220px]"><label className="block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Search projects
          <input
            aria-label="Search projects" className="mt-2 w-full rounded-xl border px-3.5 py-3 text-sm outline-none" type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label><label className="block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500" htmlFor="client-project-status">Status
          <select id="client-project-status" className="mt-2 w-full rounded-xl border px-3.5 py-3 text-sm outline-none" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="completed">Completed</option>
            <option value="on_hold">On hold</option>
          </select>
        </label>
      </div>
      </div>
      <Resource<Project[]> path="/api/client/projects">
        {(projects) => {
          const visible = projects.filter(
            (p) =>
              (!status || p.status === status) &&
              [p.name, p.description]
                .join(' ')
                .toLowerCase()
                .includes(search.trim().toLowerCase()),
          );
          return visible.length ? (
            <div className="grid gap-4 lg:grid-cols-2">
              {visible.map((p) => (
                <ProjectCard key={p.id} project={p} />
              ))}
            </div>
          ) : (
            <p className="rounded-2xl border border-dashed border-white/[0.12] p-10 text-center text-sm text-slate-500">
              {projects.length
                ? 'No matching projects.'
                : 'No joined projects.'}
            </p>
          );
        }}
      </Resource>
    </section>
  );
}
