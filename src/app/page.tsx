import { SessionEntry } from '@/components/role-routing';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Welcome' };

export default function HomePage() { return <SessionEntry mode="root" />; }
