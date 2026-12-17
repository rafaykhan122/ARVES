import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'ARVES',
};

export default function GetStartedLayout({ children }: { children: React.ReactNode }) {
  return children;
}
