import { beforeAll, describe, expect, it } from 'vitest';
import type { Skill } from '@entoli/sdk/skill';
import { memoryDb, type DB } from '@/db';
import { createApp, createKey, getApp, saveSkill, setPlan, upsertUser } from '@/lib/apps';
import { createApproval, decide, decidedApprovals, listApprovals } from '@/lib/approvals';
import { planToTry, PLAN } from '@/lib/plan-try';
import { giveFeedback, progressOf } from '@/lib/progress';
import raw from '../../../examples/notes-app/entoli.skill.json';

let db: DB;
beforeAll(async () => { db = await memoryDb(); });
const skill = raw as unknown as Skill;

async function setup(layer: 'L1' | 'L3' = 'L3') {
  const u = await upsertUser(db, { githubId: `ap${Math.random()}`, login: 'ap' });
  const { app } = await createApp(db, u.id, { name: 'Home', level: layer, voice: 'voice' });
  await setPlan(db, app.id, 'l2');
  const r = await saveSkill(db, u.id, app.id, { ...skill, layer, mode: 'voice' }, 'published');
  if (!r.ok) throw new Error(r.errors.join());
  const { key } = await createKey(db, u.id, app.id);
  return { app, key, user: u };
}

describe('approvals: a child asks, the owner decides in the dashboard, the app runs it', () => {
  it('stores a request, lists it, hands decisions back to the app once', async () => {
    const { app, key } = await setup();
    expect((await createApproval(db, 'ek_nope', {})).status).toBe(401);
    expect((await createApproval(db, key, { approvers: ['parent'], steps: [{ act: 'shop.buy' }] })).status).toBe(400);
    const ok = await createApproval(db, key, { by: 'child', approvers: ['parent'], said: 'new note buy film', summary: 'New note · buy film', steps: [{ act: 'note.create', values: { text: 'buy film' } }] });
    expect(ok.status).toBe(201);
    const pending = await listApprovals(db, app.id);
    expect(pending.map((r) => r.summary)).toEqual(['New note · buy film']);
    expect((await decidedApprovals(db, key)).body.decided).toEqual([]);           // nothing decided yet
    expect(await decide(db, app.id, pending[0]!.id, true)).toBe(true);
    expect(await decide(db, app.id, pending[0]!.id, false)).toBe(false);         // decided once
    const got = (await decidedApprovals(db, key)).body.decided as { approved: boolean; steps: unknown[] }[];
    expect(got).toMatchObject([{ approved: true, steps: [{ act: 'note.create', values: { text: 'buy film' } }] }]);
    expect((await decidedApprovals(db, key)).body.decided).toEqual([]);           // handed over once
    expect((await listApprovals(db, app.id, ['done'])).length).toBe(1);
  });
});

describe('plans in the phone preview\'s feedback', () => {
  it('a Layer 3 app has a plan to try, and the progress bar wants a "works" for it', async () => {
    const { app, user } = await setup('L3');
    const fresh = (await getApp(db, user.id, app.id))!;
    const s = { ...skill, layer: 'L3' as const };
    expect(planToTry(s)).toBe(`${skill.acts[0]!.phrases[0]} and ${skill.acts[1]!.phrases[0]}`);
    expect(planToTry({ ...skill, layer: 'L1' })).toBeNull();
    const before = await progressOf(db, fresh);
    expect(before.feedbackNeeded).toContain(PLAN);
    await giveFeedback(db, app.id, PLAN, 'good');
    expect((await progressOf(db, fresh)).feedbackNeeded).not.toContain(PLAN);
  });
});
