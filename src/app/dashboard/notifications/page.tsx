'use client';
import { withWorkspaceAccess } from '@/components/workspace-access';

import { useRouter } from 'next/navigation';
import NotificationsPanel from '../notifications-panel';
import { clearSessionAccessToken } from '../api';

function NotificationsPage() {
  const router = useRouter();
  return <NotificationsPanel isOpen onAuthFailure={() => { clearSessionAccessToken(); router.replace('/login'); }} onClose={() => router.push('/dashboard')} onUnreadCountChange={() => undefined} pageMode />;
}

export default withWorkspaceAccess(NotificationsPage);
