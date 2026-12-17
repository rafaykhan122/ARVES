import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'My Projects | ARVES' };

export default function ClientProjectsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
