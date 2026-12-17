import ClientDashboardShell from '@/components/client-dashboard-shell';
import { Suspense } from 'react';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Client Dashboard | ARVES' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<p role="status">Loading workspace…</p>}><ClientDashboardShell>{children}</ClientDashboardShell></Suspense>;
}
