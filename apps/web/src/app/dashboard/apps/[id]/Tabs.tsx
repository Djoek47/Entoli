'use client';
import { usePathname } from 'next/navigation';
import { Menu } from '@/components/Menu';

/** The three places people work in, plus everything else in one "More" menu. */
const MAIN = [['studio', 'Studio'], ['map', 'Map'], ['integrate', 'Integrate']] as const;
const MORE = [
  ['analyze', 'Analysis', 'What Entoli read in your code'], ['knowledge', 'Knowledge', 'What your app can and cannot do'],
  ['skill', 'Skill file', 'entoli.skill.json'], ['design', 'Style', 'Colours, fonts, corners'], ['sandbox', 'Sandbox', 'Run your app'],
  ['test', 'Tests', 'Walk the map'], ['keys', 'Keys', 'App keys and your coding agent'], ['usage', 'Usage', 'Requests and tokens'], ['approvals', 'Approvals', 'Requests waiting for a yes'],
] as const;
export const TABS = [...MAIN, ['project', 'Project'], ...MORE.map(([s, l]) => [s, l] as const)] as const;

export function Tabs({ id, project = false }: { id: string; project?: boolean }) {
  const path = usePathname() ?? '';
  const base = `/dashboard/apps/${id}`;
  const main = project ? [...MAIN, ['project', 'Files'] as const] : MAIN;
  return (
    <nav className="tabs" aria-label="App sections">
      {main.map(([slug, label]) => <a key={slug} href={`${base}/${slug}`} aria-current={path.startsWith(`${base}/${slug}`) ? 'page' : undefined}>{label}</a>)}
      <Menu label="More" current={path} items={MORE.map(([slug, label, hint]) => ({ href: `${base}/${slug}`, label, hint }))} />
    </nav>
  );
}
