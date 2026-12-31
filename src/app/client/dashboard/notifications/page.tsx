'use client';
import { withWorkspaceAccess } from '@/components/workspace-access';
import NotificationsPanel from '../../../dashboard/notifications-panel';
import { root } from '../resources';
function Notifications() {
  return (
    <NotificationsPanel
      clientView
      isOpen
      pageMode
      onAuthFailure={() => location.replace('/login')}
      onClose={() => location.assign(root)}
      onUnreadCountChange={() => undefined}
    />
  );
}

export default withWorkspaceAccess(Notifications);
