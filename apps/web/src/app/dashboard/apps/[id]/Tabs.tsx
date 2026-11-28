'use client';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

/** In the order people use them. "Project" only exists for apps started on Entoli. */
export const TABS = [
  ['project', 'Project'], ['analyze', 'Analyze'], ['map', 'Map'], ['knowledge', 'Knowledge'], ['skill', 'Skill'],
  ['design', 'Design'], ['integrate', 'Integrate'], ['sandbox', 'Sandbox'], ['test', 'Test'],
  ['keys', 'Keys'], ['usage', 'Usage'], ['billing', 'Billing'],
] as const;

export function Tabs({ id, project = false }: { id: string; project?: boolean }) {
  const path = usePathname();
  const nav = useRef<HTMLElement>(null);
  // On a phone the tab row scrolls: keep the current tab in view.
  useEffect(() => {
    nav.current?.querySelector<HTMLElement>('[aria-current=page]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [path]);
  return (
    <nav className="tabs" aria-label="App sections" ref={nav}>
      {TABS.filter(([slug]) => project || slug !== 'project').map(([slug, label]) => {
        const href = `/dashboard/apps/${id}/${slug}`;
        return <a key={slug} href={href} aria-current={path?.startsWith(href) ? 'page' : undefined}>{label}</a>;
      })}
    </nav>
  );
}
