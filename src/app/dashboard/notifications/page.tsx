'use client';

import { useRouter } from 'next/navigation';
import NotificationsPanel from '../notifications-panel';
import { clearSessionAccessToken } from '../api';

export default function NotificationsPage() {
  const router = useRouter();
  return <NotificationsPanel isOpen onAuthFailure={() => { clearSessionAccessToken(); router.replace('/login'); }} onClose={() => router.push('/dashboard')} onUnreadCountChange={() => undefined} pageMode />;
}
