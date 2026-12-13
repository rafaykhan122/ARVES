'use client';
import NotificationsPanel from '../../../dashboard/notifications-panel';
import { root } from '../resources';
export default function Notifications() {
  return (
    <NotificationsPanel
      isOpen
      pageMode
      onAuthFailure={() => location.replace('/login')}
      onClose={() => location.assign(root)}
      onUnreadCountChange={() => undefined}
    />
  );
}
