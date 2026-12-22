import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Switch Profile' };

export default function ClientSwitchProfileLayout({ children }: { children: React.ReactNode }) {
  return children;
}
