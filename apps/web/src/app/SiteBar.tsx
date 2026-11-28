'use client';
/** The website, operable by voice (members) or typing (everyone). */
import { defineAct, mount, type Mounted } from '@entoli/sdk';
import { useEffect, useRef } from 'react';
import { SITE_SKILL } from '@/lib/site-skill';
import { Dock } from '@/components/Dock';
import { tourActs } from '@/components/Tour';
import { LiveOrb } from './dashboard/apps/[id]/LiveOrb';

export function SiteBar({ member, signedIn }: { member: boolean; signedIn: boolean }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!el.current) return;
    const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const offs = [
      ...tourActs('site', defineAct as never, 'site'),
      defineAct('site.go', { section: 'choice' }, ({ section }) => { const prev = window.scrollY; go(String(section)); return prev; }, { undo: (y) => window.scrollTo({ top: Number(y), behavior: 'smooth' }), describe: ({ section }) => `Go to ${String(section)}` }),
      defineAct('site.start', {}, () => { location.href = signedIn ? '/dashboard' : '/login'; return null; }, { undo: () => {}, describe: () => (signedIn ? 'Open the dashboard' : 'Sign in') }),
      defineAct('site.about', {}, () => { location.href = '/about'; return null; }, { undo: () => {}, describe: () => 'About Entoli' }),
      defineAct('site.top', {}, () => { const prev = window.scrollY; window.scrollTo({ top: 0, behavior: 'smooth' }); return prev; }, { undo: (y) => window.scrollTo({ top: Number(y) }), describe: () => 'Back to the top' }),
    ];
    const m: Mounted = mount({ el: el.current, skill: SITE_SKILL, layer: 'L1', mode: member ? 'voice' : 'text', fonts: false, speak: false, placeholder: 'Try “show me pricing” or “what are the layers?”' });
    return () => { offs.forEach((o) => o()); m.unmount(); };
  }, [member, signedIn]);
  return (
    <Dock>
      <div ref={el} />
      <LiveOrb enabled={member} minutes={0} usedSeconds={0} />
      <div className="studio-hint">{member ? 'Speak or type · Esc to close' : 'Type · voice control is for members'}</div>
    </Dock>
  );
}
