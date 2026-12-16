'use client';

import { useRouter } from 'next/navigation';
import RequirementsPanel from '../requirements-panel';
import { clearSessionAccessToken } from '../api';

export default function RequirementsPage() {
  const router = useRouter();
  return <div className="min-w-0"><RequirementsPanel isOpen onAuthFailure={() => { clearSessionAccessToken(); router.replace('/login'); }} onClose={() => router.push('/dashboard')} pageMode /></div>;
}
