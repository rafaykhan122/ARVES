'use client';
import { withWorkspaceAccess } from '@/components/workspace-access';

import { useEffect, useState } from 'react';
import InvitationManager from '../../invitation-manager';
import { dashboardApi } from '../../api';
import type { Project } from '../../dashboard-types';

function ProjectInvitationsPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [selected, setSelected] = useState('');
  useEffect(() => { void dashboardApi<Project[]>('/api/projects/').then((items) => { setProjects(items); setSelected(items[0]?.id || ''); }).catch(() => undefined); }, []);
  return <div className="mx-auto w-full max-w-3xl"><h1 className="dashboard-page-title">Client invitations</h1><p className="mt-2 text-sm text-slate-500">Invite Clients to projects you own. Acceptance and membership activation are deferred to a later phase.</p>{projects.length > 0 ? <><label className="mt-6 block text-sm font-semibold text-slate-200" htmlFor="invitation-project">Project</label><select className="mt-2 w-full rounded-lg border px-3.5 py-2.5 text-sm outline-none" id="invitation-project" onChange={(event) => setSelected(event.target.value)} value={selected}>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select>{selected && <InvitationManager projectId={selected} />}</> : <p className="mt-6 rounded-xl border border-dashed border-white/[0.12] p-6 text-sm text-slate-500">Create a project before inviting a Client.</p>}</div>;
}

export default withWorkspaceAccess(ProjectInvitationsPage);
