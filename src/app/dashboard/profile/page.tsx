'use client';
import { withWorkspaceAccess } from '@/components/workspace-access';

import { useRouter } from 'next/navigation';
import ProfilePanel from '../profile-panel';
import EmailVerificationAction from '../email-verification-action';
import { clearSessionAccessToken } from '../api';

function ProfilePage() {
  const router = useRouter();
  return <><ProfilePanel isOpen onAuthFailure={() => { clearSessionAccessToken(); router.replace('/login'); }} onClose={() => router.push('/dashboard')} onUserUpdated={() => undefined} pageMode /><EmailVerificationAction /></>;
}

export default withWorkspaceAccess(ProfilePage);
