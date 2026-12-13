'use client';
import Link from 'next/link';
import ProfilePanel from '../../../dashboard/profile-panel';
import { Resource, root } from '../resources';
export default function Profile() {
  return (
    <>
      <ProfilePanel
        isOpen
        pageMode
        onAuthFailure={() => location.replace('/login')}
        onClose={() => location.assign(root)}
        onUserUpdated={() => undefined}
      />
      <Resource<{ email_verification_status: string }> path="/api/profile/me">
        {(p) => <p>Email verification: {p.email_verification_status}</p>}
      </Resource>
      <Link className="underline" href={root + '/switch-profile'}>
        Switch account
      </Link>
    </>
  );
}
