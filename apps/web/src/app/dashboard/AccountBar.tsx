'use client';
/** The account-level bar on every dashboard page outside an app (apps list, billing, admin). Inside an app, the Studio bar takes over. */
import { usePathname } from 'next/navigation';
import { HomeBar } from './HomeBar';

export function AccountBar(props: { apps: { id: string; name: string }[]; voice: boolean; member: boolean }) {
  const path = usePathname() ?? '';
  if (path.startsWith('/dashboard/apps/')) return null;
  return <HomeBar {...props} />;
}
