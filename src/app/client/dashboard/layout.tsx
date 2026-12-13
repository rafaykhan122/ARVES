import ClientDashboardShell from '@/components/client-dashboard-shell';
import { Suspense } from 'react';

export default function Layout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<p role="status">Loading workspace…</p>}><ClientDashboardShell>{children}</ClientDashboardShell></Suspense>;
}
