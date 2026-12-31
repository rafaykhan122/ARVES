'use client';
import { withWorkspaceAccess } from '@/components/workspace-access';

import { useRouter } from 'next/navigation';
import ProjectForm from '../../project-form';
import { dashboardApi } from '../../api';
import type { Project, ProjectStatus } from '../../dashboard-types';

function NewProjectPage() {
  const router = useRouter();
  async function create(value: { name: string; description: string | null; status: ProjectStatus; invite_email?: string }) {
    const project = await dashboardApi<Project>('/api/projects/', { method: 'POST', body: { name: value.name, description: value.description, status: value.status } });
    if (value.invite_email) {
      try { const invitation = await dashboardApi<{ delivery_status: string }>(`/api/projects/${project.id}/invitations`, { method: 'POST', body: { recipient_email: value.invite_email } }); if (invitation.delivery_status !== "accepted") { router.replace(`/dashboard/projects/${project.id}?section=members&invitation=delivery-failed`); return; } } catch { router.replace(`/dashboard/projects/${project.id}?section=members&invitation=failed`); return; }
    }
    router.replace(`/dashboard/projects/${project.id}`);
  }
  return <div className="mx-auto max-w-2xl"><h1 className="dashboard-page-title">Create New Project</h1><p className="mt-2 text-sm text-slate-500">Set up your project workspace and invite your client to collaborate.</p><div className="mt-7 rounded-2xl border border-white/[0.08] bg-white/[0.045] p-5 shadow-sm sm:p-6"><ProjectForm allowInvitation submitLabel="Create project" onCancel={() => router.push('/dashboard/projects')} onSubmit={create} /></div></div>;
}

export default withWorkspaceAccess(NewProjectPage);
