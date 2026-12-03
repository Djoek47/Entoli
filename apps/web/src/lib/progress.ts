/**
 * How far the integration is: one bar, 0-100%. It can only reach 100% with the owner's feedback on the voice
 * menus they tried: the app is "done" when its owner says the menus work, not when Entoli thinks so.
 * Layer 2 goes deeper (the AI answers), so it asks for feedback on every exposed feature; Layer 1 on the main ones.
 */
import { and, desc, eq, inArray } from 'drizzle-orm';
import { actLayer } from '@entoli/sdk/skill';
import type { DB } from '@/db';
import { analyses, apps, feedback, integrations, interviews, sandboxes } from '@/db/schema';
import { skillOf } from './apps';
import { PLAN, planToTry } from './plan-try';

type AppRow = typeof apps.$inferSelect;
export type Stage = { id: string; label: string; weight: number; done: number; hint: string };

export async function progressOf(db: DB, app: AppRow): Promise<{ percent: number; stages: Stage[]; feedbackNeeded: string[] }> {
  const skill = skillOf(app);
  const [[an], [iv], ints, sbx, fb] = await Promise.all([
    db.select({ id: analyses.id }).from(analyses).where(and(eq(analyses.appId, app.id), eq(analyses.status, 'done'))).limit(1),
    db.select({ context: interviews.context }).from(interviews).where(eq(interviews.appId, app.id)),
    db.select({ changes: integrations.changes, status: integrations.status }).from(integrations).where(eq(integrations.appId, app.id)),
    db.select({ id: sandboxes.id }).from(sandboxes).where(and(eq(sandboxes.appId, app.id), inArray(sandboxes.status, ['ready', 'stopped']))).limit(1),
    db.select({ act: feedback.act, verdict: feedback.verdict }).from(feedback).where(eq(feedback.appId, app.id)).orderBy(desc(feedback.createdAt)),
  ]);
  const exposed = (skill?.acts ?? []).filter((a) => actLayer(skill!, a) !== 'off');
  // Layer 1 asks for feedback on the main features (up to 5); Layer 2 on every exposed one.
  const wanted = (app.level !== 'L1' ? exposed : exposed.slice(0, 5)).map((a) => a.name);
  // Layer 3: a plan (two features in one sentence) is part of what the owner says works.
  if (planToTry(skill)) wanted.push(PLAN);
  const latest = new Map<string, string>();
  for (const f of fb) if (!latest.has(f.act)) latest.set(f.act, f.verdict);
  const good = wanted.filter((n) => latest.get(n) === 'good').length;
  const changes = ints.flatMap((i) => i.changes);
  const stages: Stage[] = [
    { id: 'read', label: 'Read and map', weight: 15, done: an || app.origin?.kind === 'blank' ? 1 : skill ? 0.5 : 0, hint: 'Entoli reads your code and maps every screen and feature.' },
    { id: 'interview', label: 'Interview', weight: 25, done: (iv?.context ?? 0) / 99, hint: 'Answer Entoli\'s questions, by voice or typing, until the context bar is full.' },
    { id: 'style', label: 'Style', weight: 10, done: app.design ? 1 : 0, hint: 'Take your app\'s own look, or pick one.' },
    // A project Entoli started from an idea has the voice menus built in from the first file.
    { id: 'integrate', label: 'Integrate', weight: 15, done: (app.origin?.kind === 'blank' && !app.repo) || changes.some((c) => c.status === 'approved') || ints.some((i) => i.status === 'pr_opened') ? 1 : changes.length ? 0.5 : 0, hint: 'Entoli (or your own coding agent) wires each feature.' },
    { id: 'try', label: 'Try on a phone', weight: 10, done: sbx.length || latest.size ? 1 : 0, hint: 'Try the voice menus in the phone preview.' },
    { id: 'feedback', label: 'Your feedback', weight: 25, done: wanted.length ? good / wanted.length : 0, hint: app.level !== 'L1' ? 'Say "works" or "needs a fix" for every feature (Layers 2 and 3 go deeper).' : 'Say "works" or "needs a fix" for the main features.' },
  ];
  const raw = stages.reduce((n, s) => n + s.weight * Math.min(1, s.done), 0);
  const complete = wanted.length > 0 && good === wanted.length;
  return { percent: complete ? Math.round(raw) : Math.min(99, Math.round(raw)), stages, feedbackNeeded: wanted.filter((n) => latest.get(n) !== 'good') };
}

export async function giveFeedback(db: DB, appId: string, act: string, verdict: 'good' | 'fix', note?: string) {
  await db.insert(feedback).values({ appId, act, verdict, ...(note ? { note: note.slice(0, 1000) } : {}) });
}
