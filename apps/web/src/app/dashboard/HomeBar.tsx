'use client';
/**
 * The dashboard home, operable by voice: open an app, connect a repository, start from an idea, billing, tokens.
 * Members get always-on voice (the orb): no typing at all. Everyone can type to the bar.
 */
import { defineAct, mount, type Mounted } from '@entoli/sdk';
import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { HOME_SKILL, spokenRepo } from '@/lib/home-skill';
import { accountPortalAction, buyPackAction, subscribeAction } from './billing/actions';
import { connectByVoiceAction, startBlankByVoiceAction } from './actions';
import { LiveOrb } from './apps/[id]/LiveOrb';
import { Dock } from '@/components/Dock';
import { tourActs } from '@/components/Tour';

export function HomeBar({ apps, voice, member = false }: { apps: { id: string; name: string }[]; voice: boolean; member?: boolean }) {
  const el = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const live = useRef(apps);
  live.current = apps;
  useEffect(() => {
    if (!el.current) return;
    const lvl = (v: unknown): 'L1' | 'L2' | 'L3' => (v === 'L3' ? 'L3' : v === 'L2' ? 'L2' : 'L1');
    const offs = [
      ...tourActs('home', defineAct as never, 'app'),
      defineAct('home.open', { app: { type: 'choice', options: () => live.current.map((a) => ({ value: a.id, label: a.name })) } }, ({ app }) => { router.push(`/dashboard/apps/${String(app)}/studio`); return null; }, { undo: () => router.push('/dashboard'), describe: ({ app }) => `Open ${live.current.find((a) => a.id === app)?.name ?? 'the app'}` }),
      defineAct('home.connect', { repo: 'freeText', level: 'choice' }, async ({ repo, level }) => {
        const r = await connectByVoiceAction(spokenRepo(String(repo)), lvl(level));
        router.push(`/dashboard/apps/${r.appId}/studio`);
        return r;
      }, { prepare: (s) => ({ repo: spokenRepo(String(s.repo ?? '')), level: s.level ?? 'L1' }), describe: ({ repo }) => `Connect ${String(repo)}`, say: (r) => `Connected ${(r as { name: string }).name}. Say "read my code" when you are ready.` }),
      defineAct('home.start', { description: 'freeText', level: 'choice' }, async ({ description, level }) => {
        const r = await startBlankByVoiceAction(String(description), undefined, lvl(level));
        router.push(`/dashboard/apps/${r.appId}/studio`);
        return r;
      }, { prepare: (s) => ({ description: s.description, level: s.level ?? 'L1' }), describe: ({ description }) => `Start: ${String(description).slice(0, 60)}`, say: () => 'Started. I wrote the skill first. Say "interview me" to tell me more.' }),
      defineAct('home.billing', {}, () => { router.push('/dashboard/billing'); return null; }, { undo: () => router.back(), readOnly: true, describe: () => 'Billing' }),
      defineAct('home.buy', {}, async () => { await buyPackAction(); }, { describe: () => 'Buy more tokens' }),
      defineAct('home.subscribe', {}, async () => { await (member ? accountPortalAction() : subscribeAction()); }, { describe: () => (member ? 'Open your subscription' : 'Subscribe') }),
      defineAct('home.setup', {}, () => { router.push('/dashboard/admin/setup'); return null; }, { undo: () => router.back(), readOnly: true, describe: () => 'Setup checklist', say: () => 'Here is what is set up, and what is missing.' }),
      defineAct('home.apps', {}, () => { router.push('/dashboard'); return null; }, { undo: () => router.back(), readOnly: true, describe: () => 'Your apps' }),
      defineAct('home.newApp', {}, () => { if (location.pathname !== '/dashboard') { router.push('/dashboard?new=1'); return null; } (document.querySelector('.page-head .btn.primary') as HTMLButtonElement | null)?.click(); return null; }, { readOnly: true, describe: () => 'New app' }),
    ];
    const m: Mounted = mount({ el: el.current, skill: HOME_SKILL, layer: 'L1', mode: voice ? 'voice' : 'text', fonts: false, speak: false, placeholder: 'Try “connect acme/shop” or “open Fieldnotes”' });
    document.body.classList.add('has-studio');
    return () => { offs.forEach((o) => o()); m.unmount(); document.body.classList.remove('has-studio'); };
  }, [router, voice, member]);
  return (
    <Dock>
      <div ref={el} />
      <LiveOrb enabled={voice} minutes={0} usedSeconds={0} />
      <div className="studio-hint">{voice ? 'Speak or type · Esc to close' : 'Type · voice is for members'}</div>
    </Dock>
  );
}
