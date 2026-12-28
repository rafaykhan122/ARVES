import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Notifications' };

export default function EngineerNotificationsLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-w-0">{children}</div>;
}
