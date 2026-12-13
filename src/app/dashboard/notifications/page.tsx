'use client';

import { useRouter } from 'next/navigation';
import NotificationsPanel from '../notifications-panel';

export default function NotificationsPage() {
  const router = useRouter();
  return <NotificationsPanel isOpen onAuthFailure={() => { sessionStorage.removeItem('access_token'); router.replace('/login'); }} onClose={() => router.push('/dashboard')} onUnreadCountChange={() => undefined} pageMode />;
}
