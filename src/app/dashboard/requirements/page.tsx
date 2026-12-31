'use client';
import { withWorkspaceAccess } from '@/components/workspace-access';

import { useRouter } from 'next/navigation';
import RequirementsPanel from '../requirements-panel';
import { clearSessionAccessToken } from '../api';

function RequirementsPage() {
  const router = useRouter();
  return <div className="min-w-0"><RequirementsPanel isOpen onAuthFailure={() => { clearSessionAccessToken(); router.replace('/login'); }} onClose={() => router.push('/dashboard')} pageMode /></div>;
}

export default withWorkspaceAccess(RequirementsPage);
