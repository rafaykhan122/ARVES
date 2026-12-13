'use client';

import { useRouter } from 'next/navigation';
import RequirementsPanel from '../requirements-panel';

export default function RequirementsPage() {
  const router = useRouter();
  return <div className="min-w-0"><RequirementsPanel isOpen onAuthFailure={() => { sessionStorage.removeItem('access_token'); router.replace('/login'); }} onClose={() => router.push('/dashboard')} pageMode /></div>;
}
