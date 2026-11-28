'use client';
/**
 * The dashboard's own Entoli bar. L2 plan: the voice tool (Entoli's AI answers
 * and drives the dashboard). Other plans: Layer 1, the device answers.
 */
import { defineAct, mount, type Mounted, type RemoteChoice } from '@entoli/sdk';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { applyPresetAction, mergePrAction, startBlankByVoiceAction, acceptProposalAction, proposeAction, undoProposalAction, whyAction, extractDesignAction, resetDesignTweaksAction, tweakDesignAction, changeStatusAction, openPrAction, publishSkillAction, runChecksAction, setActLayerAction, startAnalysisAction, startIntegrationAction, startSandboxAction } from '../../actions';
import { pickFeatures, STUDIO_SKILL } from '@/lib/studio-skill';
import { LiveOrb } from './LiveOrb';
import { Dock } from '@/components/Dock';
import { tourActs } from '@/components/Tour';
import { feedbackAction, setCategoryAction } from './studio/actions';

export type StudioProps = {
  appId: string;
  appName: string;
  repo: string | null;
  voiceTool: boolean;
  voiceInput: boolean;
  liveMinutes: number;
  liveUsedSeconds: number;
  quota: number;
  used: number;
  acts: { name: string; title: string; layer: string }[];
  sandboxId: string | null;
  integration: { id: string; changes: { id: string; title: string; file: string; status: string }[] } | null;
  /** Entoli's open pull request, ready to merge on a yes. */
  mergeable: string | null;
};

const form = (entries: Record<string, string | string[]>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(entries)) for (const x of Array.isArray(v) ? v : [v]) f.append(k, x);
  return f;
};

export function StudioBar(props: StudioProps) {
  const el = useRef<HTMLDivElement>(null);
  const live = useRef(props);
  live.current = props;
  const router = useRouter();
  const path = usePathname();
  const pathRef = useRef(path);
  pathRef.current = path;

  useEffect(() => {
    if (!el.current) return;
    const p = () => live.current;
    const base = `/dashboard/apps/${props.appId}`;
    const refresh = () => router.refresh();
    const changeOptions = () => (p().integration?.changes ?? []).map((c) => ({ value: c.id, label: c.title, aliases: [c.file, c.file.split('/').pop() ?? ''] }));
    const offs = [
      ...tourActs('studio', defineAct as never, 'app'),
      defineAct('studio.go', { tab: 'choice' }, ({ tab }) => { const prev = pathRef.current; router.push(`${base}/${String(tab)}`); return prev; }, { undo: (prev) => router.push(String(prev)) }),
      defineAct('studio.start', { description: 'freeText' }, async ({ description }) => {
        const r = await startBlankByVoiceAction(String(description));
        router.push(`/dashboard/apps/${r.appId}/project`);
        return r;
      }, { describe: ({ description }) => `Start a new project: ${String(description).slice(0, 80)}`, say: (r) => `Started. I wrote the skill first and a starter app that runs.${(r as { note?: string })?.note ? ` ${(r as { note?: string }).note}` : ''} Connect your coding agent in the Keys tab to build the rest.` }),
      defineAct('studio.category', { category: 'choice' }, async ({ category }) => {
        const before = document.querySelector<HTMLSelectElement>('.cat-pick select')?.value ?? 'general';
        const v = await setCategoryAction(props.appId, String(category));
        window.dispatchEvent(new CustomEvent('entoli:interview-view', { detail: v }));
        return before;
      }, { undo: async (prev) => { const v = await setCategoryAction(props.appId, String(prev)); window.dispatchEvent(new CustomEvent('entoli:interview-view', { detail: v })); }, describe: ({ category }) => `Kind of app: ${String(category)}`, say: () => 'Done. My questions now fit that kind of app.' }),
      defineAct('studio.interview', {}, async () => {
        if (!location.pathname.endsWith('/studio')) { router.push(`${base}/studio#s2`); await new Promise((r) => setTimeout(r, 900)); }
        window.dispatchEvent(new CustomEvent('entoli:interview-start'));
      }, { readOnly: true, describe: () => 'Interview', say: () => 'Starting the interview. Answer out loud.' }),
      defineAct('studio.preview', {}, async () => {
        if (!location.pathname.endsWith('/studio')) { router.push(`${base}/studio#s5`); return; }
        document.getElementById('s5')?.scrollIntoView({ behavior: 'smooth' });
      }, { readOnly: true, describe: () => 'Phone preview', say: () => 'Here is the phone preview. Try a menu, then say works or needs a fix.' }),
      defineAct('studio.works', { act: { type: 'choice', options: () => p().acts.map((a) => ({ value: a.name, label: a.title, aliases: [a.name] })) } }, async ({ act }) => {
        await feedbackAction(props.appId, String(act), 'good'); refresh(); return String(act);
      }, { undo: async (a) => { await feedbackAction(props.appId, String(a), 'fix'); refresh(); }, describe: ({ act }) => `${String(act)} works` }),
      defineAct('studio.fix', { act: { type: 'choice', options: () => p().acts.map((a) => ({ value: a.name, label: a.title, aliases: [a.name] })) } }, async ({ act }) => {
        await feedbackAction(props.appId, String(act), 'fix'); refresh(); return String(act);
      }, { undo: async (a) => { await feedbackAction(props.appId, String(a), 'good'); refresh(); }, describe: ({ act }) => `${String(act)} needs a fix` }),
      defineAct('studio.merge', {}, async () => {
        const id = p().mergeable; if (!id) throw new Error('There is no pull request from Entoli to merge yet. Say "open the pull request" first.');
        await mergePrAction(props.appId, id);
      }, { describe: () => 'Merge Entoli\'s pull request into your main branch', say: () => 'Merged. The voice menus are in your code base.' }),
      defineAct('studio.home', {}, () => { router.push('/dashboard'); return null; }, { readOnly: true, describe: () => 'Your apps' }),
      defineAct('studio.look', { preset: 'choice' }, async ({ preset }) => { await applyPresetAction(props.appId, String(preset)); refresh(); }, { undo: async () => { await extractDesignAction(props.appId); refresh(); }, describe: ({ preset }) => `Style: ${String(preset)}` }),
      defineAct('studio.download', {}, () => { location.href = `/api/apps/${props.appId}/export`; return null; }, { readOnly: true, describe: () => 'Download', say: () => 'Downloading your files.' }),
      defineAct('studio.analyze', {}, async () => { await startAnalysisAction(props.appId); }, { describe: () => `Analysis of ${p().repo ?? 'the repository'} started`, say: () => 'Reading your repository. When it is done, ask me what to expose.' }),
      defineAct('studio.integrate', { features: 'freeText', layer: 'choice', mode: 'choice', settingsBy: 'choice' }, async (s) => {
        await startIntegrationAction(props.appId, form({
          features: String(s.features).split(',').filter(Boolean), layer: String(s.layer), mode: String(s.mode),
          settingsBy: String(s.settingsBy), design: 'entoli', confirm: 'contract',
        }));
      }, {
        // Fill the defaults before the card, so it shows exactly what will be prepared.
        prepare: (s) => {
          const features = pickFeatures(typeof s.features === 'string' ? s.features : '', p().acts.filter((a) => a.layer !== 'off'));
          if (!features.length) return 'I could not match those features. Say "all", or name them as they appear in the Map tab.';
          return { features: features.join(','), layer: s.layer ?? (p().voiceTool ? 'L2' : 'L1'), mode: s.mode ?? 'voice', settingsBy: s.settingsBy ?? 'admins' };
        },
        describe: (s) => `Preparing the integration: ${String(s.features).split(',').length} features`,
        say: () => 'Preparing the changes. Look them over in the integration tab, or say approve all.',
      }),
      defineAct('studio.sandbox', {}, async () => { await startSandboxAction(props.appId); }, { describe: () => 'Starting the test sandbox', say: () => 'Starting the sandbox. Give it a minute, then say run the checks.' }),
      defineAct('studio.checks', {}, async () => {
        const id = p().sandboxId; if (!id) throw new Error('Start the test sandbox first.');
        await runChecksAction(props.appId, id);
      }, { describe: () => 'Ran the checks' }),
      defineAct('studio.design', {}, async () => { await extractDesignAction(props.appId); }, { describe: () => 'Extracted your design system', say: () => 'Done. I read your design. Look at the preview, and tell me what to change, for example rounder.' }),
      defineAct('studio.tweak', { instruction: 'freeText' }, async ({ instruction }) => {
        await tweakDesignAction(props.appId, form({ instruction: String(instruction) })); refresh();
      }, { undo: async () => { await resetDesignTweaksAction(props.appId); refresh(); }, describe: ({ instruction }) => `Design: ${String(instruction)}` }),
      defineAct('studio.propose', {}, async () => proposeAction(props.appId), { readOnly: true, describe: () => 'Proposal ready', say: (r) => (r as { spoken: string }).spoken }),
      defineAct('studio.accept', {}, async () => acceptProposalAction(props.appId), {
        undo: async () => { await undoProposalAction(props.appId); refresh(); },
        describe: () => 'Accepted the proposal',
        say: (r) => `Done. I changed ${(r as { changed: number }).changed} features. You can say undo, or move any of them yourself.`,
      }),
      defineAct('studio.why', { act: { type: 'choice', options: () => p().acts.map((a) => ({ value: a.name, label: a.title, aliases: [a.name] })) } }, async ({ act }) => whyAction(props.appId, String(act)), { readOnly: true, say: (r) => String(r), describe: ({ act }) => `Why ${String(act)}` }),
      defineAct('studio.approve', { change: { type: 'choice', options: changeOptions } }, async ({ change }) => {
        const i = p().integration; if (!i) throw new Error('No prepared changes yet.');
        await changeStatusAction(props.appId, i.id, String(change), 'approved'); refresh(); return change;
      }, { undo: async (c) => { const i = p().integration; if (i) { await changeStatusAction(props.appId, i.id, String(c), 'pending'); refresh(); } } }),
      defineAct('studio.reject', { change: { type: 'choice', options: changeOptions } }, async ({ change }) => {
        const i = p().integration; if (!i) throw new Error('No prepared changes yet.');
        await changeStatusAction(props.appId, i.id, String(change), 'rejected'); refresh(); return change;
      }, { undo: async (c) => { const i = p().integration; if (i) { await changeStatusAction(props.appId, i.id, String(c), 'pending'); refresh(); } } }),
      defineAct('studio.approveAll', {}, async () => {
        const i = p().integration; if (!i) throw new Error('No prepared changes yet.');
        const pending = i.changes.filter((c) => c.status === 'pending').map((c) => c.id);
        for (const c of pending) await changeStatusAction(props.appId, i.id, c, 'approved');
        refresh(); return pending;
      }, { undo: async (ids) => { const i = p().integration; if (i) { for (const c of ids as string[]) await changeStatusAction(props.appId, i.id, c, 'pending'); refresh(); } } }),
      defineAct('studio.layer', { act: { type: 'choice', options: () => p().acts.map((a) => ({ value: a.name, label: a.title, aliases: [a.name] })) }, layer: 'choice' }, async ({ act, layer }) => {
        const prev = p().acts.find((a) => a.name === act)?.layer ?? 'L1';
        await setActLayerAction(props.appId, String(act), form({ layer: String(layer) })); refresh(); return prev;
      }, { undo: async (prev, s) => { await setActLayerAction(props.appId, String(s.act), form({ layer: String(prev) })); refresh(); } }),
      defineAct('studio.publish', { app: 'freeText' }, async () => {
        const r = await publishSkillAction(props.appId);
        if (!r.ok) throw new Error(r.message);
        refresh();
      }, { prepare: () => ({ app: p().appName }) }),
      defineAct('studio.openPr', { repo: 'freeText', changes: 'freeText' }, async () => {
        const i = p().integration; if (!i) throw new Error('No prepared changes yet.');
        await openPrAction(props.appId, i.id);
      }, {
        prepare: () => {
          const approved = p().integration?.changes.filter((c) => c.status === 'approved') ?? [];
          if (!approved.length) return 'Approve at least one change first. Say "approve all", or name a change.';
          return { repo: p().repo ?? '', changes: approved.map((c) => c.title).join('; ') };
        },
      }),
    ];

    const resolver = props.voiceTool
      ? async (req: object): Promise<RemoteChoice> => {
        const res = await fetch('/api/studio/intent', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...req, appId: props.appId }) });
        const body = await res.json().catch(() => ({})) as RemoteChoice & { error?: string };
        if (!res.ok) throw new Error(body?.error ?? `HTTP ${res.status}`);
        return body;
      }
      : undefined;
    let m: Mounted | null = null;
    m = mount({
      el: el.current,
      skill: STUDIO_SKILL,
      layer: props.voiceTool ? 'L2' : 'L1',
      mode: props.voiceInput ? 'voice' : 'text',
      fonts: false,
      speak: false, // spoken replies come from the live conversation, when it is on
      placeholder: 'Try “interview me” or “read my code”',
      ...(resolver ? { resolver } : {}),
    });
    document.body.classList.add('has-studio');
    // A card waiting on stage (a yes, a question) opens the dock so it is never hidden.
    const watch = new MutationObserver(() => { if (el.current?.querySelector('.entoli-stage:not(:empty)')) window.dispatchEvent(new CustomEvent('entoli:dock-open')); });
    if (el.current) watch.observe(el.current, { childList: true, subtree: true });
    return () => { watch.disconnect(); offs.forEach((off) => off()); m?.unmount(); document.body.classList.remove('has-studio'); };
    // Mounted once per app page; live data is read through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.appId, props.voiceTool, props.voiceInput]);

  return (
    <Dock>
      <div ref={el} />
      <LiveOrb appId={props.appId} enabled={props.liveMinutes > 0 && props.voiceTool} minutes={props.liveMinutes} usedSeconds={props.liveUsedSeconds} />
      <div className="studio-hint">{props.voiceTool ? 'Speak or type · Esc to close' : 'Type · voice is for members'}</div>
    </Dock>
  );
}
