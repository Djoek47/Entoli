/** The dashboard's own skill (the voice tool). Client-safe: no server imports. */
import { validateSkill, type Skill } from '@entoli/sdk/skill';
import { CATEGORIES } from './classify';

const TABS = ['studio', 'project', 'analyze', 'map', 'knowledge', 'skill', 'keys', 'usage', 'billing', 'design', 'integrate', 'sandbox', 'test', 'approvals'];

export const STUDIO_SKILL: Skill = {
  entoli: '0.1',
  app: { name: 'Entoli dashboard' },
  layer: 'L2',
  mode: 'voice',
  map: TABS.map((t) => ({ id: `tab.${t}`, kind: 'screen' as const, title: t.charAt(0).toUpperCase() + t.slice(1), path: `/dashboard/apps/:id/${t}` })),
  knowledge: [
    { topic: 'integrate by voice', can: true, answer: 'Yes. Say "integrate new note and search, by voice". I prepare the changes; you approve each one; then say "open the pull request".', phrases: ['voice tool', 'speak my app', 'without typing'] },
    { topic: 'write code', can: true, answer: 'Yes, as a pull request. Every change is shown as a diff and goes in only if you approve it.' },
    { topic: 'change my code without asking', can: false, answer: 'No. Nothing reaches your repository until you approve the changes and say "open the pull request".', phrases: ['push to main', 'commit directly'] },
    { topic: 'claude code cursor', can: true, answer: 'Yes. On the Skill tab, download the skill for Claude Code, Cursor or AGENTS.md; your agent can wire it.', phrases: ['coding agent', 'export the skill'] },
    { topic: 'test my app', can: true, answer: 'Yes. Say "start the sandbox": your app runs with the Entoli layer, including changes you have not approved yet, and I can check every feature.', phrases: ['sandbox', 'try it first'] },
    { topic: 'match my design', can: true, answer: 'Yes. Say "match my design": I read your CSS, Tailwind and theme files, and your running app if the sandbox is up. Then say things like "rounder" or "make the accent blue".', phrases: ['design system', 'theme', 'colours', 'fonts'] },
    { topic: 'what to expose', can: true, answer: 'Yes. Say "what should I expose": I look at every feature, tell you what I would hand to the AI, keep on the device, or leave manual, and why. Say "accept the proposal" to apply it, or "why" about any feature.', phrases: ['what should entoli take over', 'recommendations'] },
    { topic: 'start from scratch', can: true, answer: 'Yes. Say "start a new project" and describe the app. I write the skill first and a starter that already runs; your own coding agent builds the rest. To rebuild an existing app instead, use the dashboard form: the original is kept beside the new one.', phrases: ['blank project', 'new app', 'from scratch'] },
    { topic: 'layer', can: true, answer: 'Yes. Say "set search to layer one" or "turn email off". L2: the AI answers. L1: device only. Off: not connected.', phrases: ['layers', 'per feature'] },
  ],
  acts: [
    { name: 'studio.tour', title: 'Show me around', phrases: ['show me around', 'give me a tour', 'walk me through', 'tour'], radius: 'self', undo: true, slots: {} },
    { name: 'studio.tourNext', title: 'Next', phrases: ['next', 'continue', 'go on'], radius: 'self', undo: true, slots: {} },
    { name: 'studio.tourStop', title: 'Stop the tour', phrases: ['stop the tour', 'end the tour', 'stop'], radius: 'self', undo: true, slots: {} },
    { name: 'studio.go', title: 'Open a tab', phrases: ['go to', 'open', 'show me', 'take me to'], radius: 'self', undo: true,
      slots: { tab: { type: 'choice', required: true, label: 'Tab', options: TABS.map((t) => ({ value: t, ...(t === 'integrate' ? { label: 'integration', aliases: ['guided integration'] } : {}), ...(t === 'test' ? { aliases: ['tests', 'tester'] } : {}), ...(t === 'sandbox' ? { label: 'test sandbox', aliases: ['the sandbox', 'sandbox'] } : {}) })) } } },
    { name: 'studio.start', title: 'Start a new project', phrases: ['start a new project', 'build a new app', 'create a new project', 'start from empty', 'start a blank project'], radius: 'self',
      slots: { description: { type: 'freeText', required: true, label: 'The app', prompt: 'Describe the app in a sentence or two.' } } },
    { name: 'studio.category', title: 'Say what kind of app it is', phrases: ['change the category', 'set the category', 'category', 'kind of app', 'type of app', 'this app is a', 'my app is a', 'this app is an', 'my app is an'], radius: 'self', undo: true,
      slots: { category: { type: 'choice', required: true, label: 'Kind of app', options: CATEGORIES.map((c) => ({ value: c.id, label: c.label, aliases: [c.id] })) } } },
    { name: 'studio.interview', title: 'Start the interview', phrases: ['interview me', 'ask me questions', 'start the interview', 'let me tell you about my app', 'continue the interview'], radius: 'self', slots: {} },
    { name: 'studio.preview', title: 'Try it on a phone', phrases: ['show me the phone', 'try it on a phone', 'preview the menus', 'show the preview'], radius: 'self', slots: {} },
    { name: 'studio.works', title: 'Say a feature works', phrases: ['works', 'this one works', 'mark as working', 'that works'], radius: 'self', undo: true,
      slots: { act: { type: 'choice', required: true, label: 'Feature', prompt: 'Which feature works?' } } },
    { name: 'studio.fix', title: 'Say a feature needs a fix', phrases: ['needs a fix', 'that is wrong', 'does not work', 'needs work'], radius: 'self', undo: true,
      slots: { act: { type: 'choice', required: true, label: 'Feature', prompt: 'Which feature needs a fix?' } } },
    { name: 'studio.merge', title: 'Add it to my code base', phrases: ['approve and merge', 'merge it', 'add it to my code'], radius: 'external', exact: true, slots: {} },
    { name: 'studio.home', title: 'Back to my apps', phrases: ['my apps', 'back to my apps', 'all apps', 'leave this app'], radius: 'self', undo: true, slots: {} },
    { name: 'studio.look', title: 'Pick a style', phrases: ['pick a style', 'use the style', 'change the look', 'switch the style'], radius: 'self', undo: true,
      slots: { preset: { type: 'choice', required: true, label: 'Style', options: [{ value: 'entoli', label: 'Entoli' }, { value: 'midnight', label: 'Midnight', aliases: ['dark'] }, { value: 'soft', label: 'Soft' }, { value: 'bold', label: 'Bold' }, { value: 'ocean', label: 'Ocean', aliases: ['blue'] }, { value: 'mono', label: 'Mono', aliases: ['black and white', 'plain'] }] } } },
    { name: 'studio.download', title: 'Download my code', phrases: ['download my code', 'download it', 'give me the files', 'export my code'], radius: 'self', undo: true, slots: {} },
    { name: 'studio.analyze', title: 'Read the code', phrases: ['analyze', 'analyse', 'scan my repo', 'read my code', 'map my app'], radius: 'self',
      slots: {} },
    { name: 'studio.integrate', title: 'Prepare the integration', phrases: ['integrate', 'prepare the integration', 'wire up', 'expose'], radius: 'self',
      slots: {
        features: { type: 'freeText', label: 'Features', prompt: 'Which features? Say "all" or name them.' },
        layer: { type: 'choice', label: 'Layer', options: [{ value: 'L3', aliases: ['layer three', 'layer 3', 'full control'] }, { value: 'L2', aliases: ['layer two', 'layer 2', 'deep', 'with ai'] }, { value: 'L1', aliases: ['layer one', 'layer 1', 'menus', 'no ai', 'device only'] }] },
        mode: { type: 'choice', label: 'Voice', options: [{ value: 'max', label: 'Max', aliases: ['speaks back', 'talks back', 'max'] }, { value: 'voice', label: 'Base', aliases: ['base', 'by voice', 'spoken'] }, { value: 'text', aliases: ['text only', 'typed'] }] },
        settingsBy: { type: 'choice', label: 'Settings by', options: [{ value: 'admins', aliases: ['admins only', 'admin'] }, { value: 'anyone' }, { value: 'nobody', aliases: ['no one', 'none'] }] },
      } },
    { name: 'studio.sandbox', title: 'Start the test sandbox', phrases: ['start the sandbox', 'test my app', 'boot the sandbox', 'let me try it'], radius: 'self', slots: {} },
    { name: 'studio.checks', title: 'Run the checks', phrases: ['run the checks', 'check it', 'test the phrases', 'try every feature'], radius: 'self', slots: {} },
    { name: 'studio.design', title: 'Match my design', phrases: ['match my design', 'extract my design', 'read my design', 'use my colours'], radius: 'self', slots: {} },
    { name: 'studio.tweak', title: 'Adjust the design', phrases: ['make it', 'adjust the design', 'change the design'], radius: 'self', undo: true,
      slots: { instruction: { type: 'freeText', required: true, label: 'What to change', prompt: 'What should change? For example: rounder, no shadow, make the accent blue.' } } },
    { name: 'studio.propose', title: 'Propose what to expose', phrases: ['what should i expose', 'what should entoli take over', 'what can be simplified', 'suggest what to add', 'propose'], radius: 'self', slots: {} },
    { name: 'studio.accept', title: 'Accept the proposal', phrases: ['accept the proposal', 'apply the proposal', 'accept my proposal', 'apply that'], radius: 'self', undo: true, kind: 'setting', slots: {} },
    { name: 'studio.why', title: 'Explain a choice', phrases: ['why is', 'why', 'explain'], radius: 'self',
      slots: { act: { type: 'choice', required: true, label: 'Feature', prompt: 'Which feature?' } } },
    { name: 'studio.approve', title: 'Approve a change', phrases: ['approve', 'approve that', 'approve this change'], radius: 'self', undo: true,
      slots: { change: { type: 'choice', required: true, label: 'Change', prompt: 'Which change?' } } },
    { name: 'studio.reject', title: 'Reject a change', phrases: ['reject', 'drop', 'discard'], radius: 'self', undo: true,
      slots: { change: { type: 'choice', required: true, label: 'Change', prompt: 'Which change?' } } },
    { name: 'studio.approveAll', title: 'Approve every change', phrases: ['approve all', 'approve everything', 'accept all'], radius: 'self', undo: true, slots: {} },
    { name: 'studio.layer', title: 'Set a feature\'s layer', phrases: ['set layer', 'turn off', 'move to layer'], radius: 'self', undo: true, kind: 'setting',
      slots: {
        act: { type: 'choice', required: true, label: 'Feature', prompt: 'Which feature?' },
        layer: { type: 'choice', required: true, label: 'Who answers', options: [{ value: 'L2', label: 'AI', aliases: ['the ai', 'ai answers', 'layer two', 'layer 2'] }, { value: 'L1', label: 'device', aliases: ['on the device', 'the device', 'layer one', 'layer 1'] }, { value: 'off', aliases: ['disconnect', 'not connected'] }] },
      } },
    { name: 'studio.publish', title: 'Publish the skill', phrases: ['publish', 'go live', 'publish the skill'], radius: 'external', exact: true,
      slots: { app: { type: 'freeText', label: 'App' } } },
    { name: 'studio.openPr', title: 'Open the pull request', phrases: ['open the pull request', 'open a pr', 'create the pull request', 'ship it'], radius: 'external', exact: true,
      slots: { repo: { type: 'freeText', label: 'Repository' }, changes: { type: 'freeText', label: 'Approved changes' } } },
  ],
};

{
  const v = validateSkill(STUDIO_SKILL);
  if (!v.ok) throw new Error(`studio skill invalid: ${v.errors.join('; ')}`);
}

/** "new note and search" → act names, by title/name words. "all" or nothing → every act. */
export function pickFeatures(said: string, acts: { name: string; title?: string }[]): string[] {
  const t = said.toLowerCase().trim();
  if (!t || /\b(all|everything|every feature)\b/.test(t)) return acts.map((a) => a.name);
  const parts = t.split(/,|\band\b|\bplus\b/).map((p) => p.trim()).filter(Boolean);
  const out = new Set<string>();
  for (const p of parts) {
    const words = p.split(/\s+/).filter((w) => w.length > 2);
    let best: { name: string; score: number } | null = null;
    for (const a of acts) {
      const hay = `${a.title ?? ''} ${a.name.replace(/[._-]/g, ' ')}`.toLowerCase();
      const score = words.filter((w) => hay.includes(w)).length / Math.max(1, words.length);
      if (score > 0 && (!best || score > best.score)) best = { name: a.name, score };
    }
    if (best) out.add(best.name);
  }
  return [...out];
}
