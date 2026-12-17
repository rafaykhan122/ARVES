import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Project Workspace | ARVES' };
// The parent ClientDashboardShell waits for client-side session validation before rendering children.
// This authenticated segment is therefore intentionally allowed to block instant-navigation validation.
export const instant = false;

export default function ClientProjectLayout({ children }: { children: React.ReactNode }) {
  return children;
}
