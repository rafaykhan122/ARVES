'use client';
import { withWorkspaceAccess } from '@/components/workspace-access';

import { useState } from 'react';
import { Resource, ProjectCard, type Project } from '../resources';

function projectCount(count: number) {
  return `${count} project${count === 1 ? '' : 's'}`;
}

function Projects() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');

  function clearFilters() {
    setSearch('');
    setStatus('');
  }

  return <section aria-label="My projects" className="w-full min-w-0 pb-8"><Resource<Project[]> path="/api/client/projects">{(projects) => { const query = search.trim().toLowerCase(); const visible = projects.filter((project) => (!status || project.status === status) && project.name.toLowerCase().includes(query)); const filtered = Boolean(query || status); return <><div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><h1 className="dashboard-page-title">My Projects</h1><p className="mt-2 text-sm font-semibold text-slate-400">{projectCount(projects.length)}</p></div>{filtered && <p className="text-sm text-slate-400">Showing {visible.length} of {projects.length} projects</p>}</div><div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center"><div className="relative min-w-0 flex-1"><label className="sr-only" htmlFor="client-project-search">Search projects</label><svg aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 5 5" /></svg><input aria-label="Search projects" className="w-full rounded-xl border px-3.5 py-2.5 pl-10 text-sm outline-none" id="client-project-search" onChange={(event) => setSearch(event.target.value)} placeholder="Search projects..." type="search" value={search} /></div><div className="sm:w-52"><label className="sr-only" htmlFor="client-project-status">Filter projects by status</label><select aria-label="Filter projects by status" id="client-project-status" className="w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none" value={status} onChange={(event) => setStatus(event.target.value)}><option value="">All statuses</option><option value="active">Active</option><option value="completed">Completed</option><option value="on_hold">On hold</option></select></div></div>{visible.length ? <div className="grid gap-4 lg:grid-cols-2">{visible.map((project) => <ProjectCard key={project.id} project={project} />)}</div> : projects.length ? <div className="rounded-2xl border border-dashed border-white/[0.12] p-6 text-center"><h2 className="text-base font-semibold text-slate-200">No matching projects</h2><button className="mt-3 rounded-lg px-3 py-2 text-sm font-semibold text-blue-300 transition hover:bg-blue-500/10 hover:text-blue-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400" onClick={clearFilters} type="button">Clear filters</button></div> : <div className="rounded-2xl border border-dashed border-white/[0.12] p-6 text-center"><h2 className="text-base font-semibold text-slate-200">No projects yet</h2><p className="mt-2 text-sm text-slate-400">You&apos;ll see projects here when an Engineer invites you.</p></div>}</>; }}</Resource></section>;
}

export default withWorkspaceAccess(Projects);
