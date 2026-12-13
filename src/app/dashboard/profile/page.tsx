'use client';

import { useRouter } from 'next/navigation';
import ProfilePanel from '../profile-panel';
import EmailVerificationAction from '../email-verification-action';

export default function ProfilePage() {
  const router = useRouter();
  return <><ProfilePanel isOpen onAuthFailure={() => { sessionStorage.removeItem('access_token'); router.replace('/login'); }} onClose={() => router.push('/dashboard')} onUserUpdated={() => undefined} pageMode /><EmailVerificationAction /></>;
}
