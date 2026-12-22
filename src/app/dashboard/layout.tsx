import { Suspense } from 'react';
import DashboardShell from './dashboard-shell';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Engineer Dashboard' };

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<main className="min-h-screen bg-[var(--theme-page)]" />}><DashboardShell>{children}</DashboardShell></Suspense>;
}
