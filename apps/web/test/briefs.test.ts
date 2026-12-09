import { beforeAll, describe, expect, it } from 'vitest';
import type { Skill } from '@entoli/sdk/skill';
import { memoryDb, type DB } from '@/db';
import { createApp, createKey, saveSkill, setPlan, upsertUser } from '@/lib/apps';
import { createApproval, decideFromApp, pendingForRole } from '@/lib/approvals';
import { briefFromApp, latestBrief, resolvesPublic, runScheduledBriefs, safeFactsUrl, setBriefSchedule } from '@/lib/briefs';
import type { Chooser } from '@/lib/intent';
import raw from '../../../examples/notes-app/entoli.skill.json';

let db: DB;
beforeAll(async () => { db = await memoryDb(); });
const skill = raw as unknown as Skill;
const act = skill.acts[0]!.name;

async function setup(layer: 'L1' | 'L3' = 'L3') {
  const u = await upsertUser(db, { githubId: `br${Math.random()}`, login: 'br' });
  const { app } = await createApp(db, u.id, { name: 'Home', level: layer, voice: 'voice' });
  await setPlan(db, app.id, 'l2');
  const r = await saveSkill(db, u.id, app.id, { ...skill, layer, mode: 'voice' }, 'published');
  if (!r.ok) throw new Error(r.errors.join());
  const { key } = await createKey(db, u.id, app.id);
  return { app, key };
}

const choose: Chooser = async () => ({ choice: { act: null, say: 'Two notes are old. Tidy them?', steps: [{ act, slots: {} }, { act: 'nope.made.up', slots: {} }] } as never, usage: { input: 1, output: 1 } as never, costMicros: 0 });

describe('a parent decides on their own device', () => {
  it('lists only what waits for their role, and only an approver may decide, once', async () => {
    const { key } = await setup();
    await createApproval(db, key, { by: 'child', approvers: ['parent'], said: 'x', summary: 'Buy a reward', steps: [{ act, values: {} }] });
    const mine = (await pendingForRole(db, key, 'parent')).body.pending as { id: string }[];
    expect(mine.length).toBe(1);
    expect(((await pendingForRole(db, key, 'child')).body.pending as unknown[]).length).toBe(0);
    expect((await decideFromApp(db, key, { id: mine[0]!.id, approve: true, role: 'child' })).status).toBe(403);
    expect((await decideFromApp(db, key, { id: '00000000-0000-0000-0000-000000000000', approve: true, role: 'parent' })).status).toBe(404);
    expect((await decideFromApp(db, key, { id: mine[0]!.id, approve: true, role: 'parent' })).status).toBe(200);
    expect((await decideFromApp(db, key, { id: mine[0]!.id, approve: false, role: 'parent' })).status).toBe(409);
    expect((await decideFromApp(db, 'ek_nope', {})).status).toBe(401);
  });
});

describe('scheduled briefs', () => {
  it('writes a brief from facts with declared steps only, and a device picks up the newest', async () => {
    const { key } = await setup();
    expect((await briefFromApp(db, key, { facts: [] }, { choose, modelAvailable: true })).status).toBe(400);
    const r = await briefFromApp(db, key, { facts: ['2 notes older than a month'] }, { choose, modelAvailable: true });
    expect(r.body).toMatchObject({ say: 'Two notes are old. Tidy them?' });
    const got = (await latestBrief(db, key, 0)).body.brief as { steps: { act: string }[]; at: number };
    expect(got.steps.map((s) => s.act)).toEqual([act]);
    expect((await latestBrief(db, key, got.at)).body.brief).toBeNull();
  });

  it('Layer 1 apps get no briefs', async () => {
    const { key } = await setup('L1');
    expect((await briefFromApp(db, key, { facts: ['x'] }, { choose, modelAvailable: true })).body).toMatchObject({ id: null });
  });

  it('refuses private addresses, and the hourly job fetches facts only at the app\'s hour', async () => {
    for (const bad of ['http://example.com/f', 'https://localhost/f', 'https://10.0.0.2/f', 'https://169.254.169.254/x', 'https://[::1]/f', 'https://db.internal/f']) expect(safeFactsUrl(bad)).toBeNull();
    expect(safeFactsUrl('https://example.com/facts')).not.toBeNull();
    expect(await resolvesPublic('x.test', async () => [{ address: '10.1.2.3' }])).toBe(false);
    expect(await resolvesPublic('x.test', async () => [{ address: '93.184.216.34' }])).toBe(true);

    const { app, key } = await setup();
    expect(await setBriefSchedule(db, app.id, 'https://127.0.0.1/f', 7)).not.toBeNull();
    expect(await setBriefSchedule(db, app.id, 'https://example.com/facts', 7)).toBeNull();
    const seen: string[] = [];
    const f = (async (u: string) => { seen.push(String(u)); return new Response(JSON.stringify({ facts: ['a note is overdue'] }), { status: 200 }); }) as typeof fetch;
    const deps = { fetch: f, choose, modelAvailable: true, resolvesPublic: async () => true };
    await runScheduledBriefs(db, new Date(Date.UTC(2026, 0, 1, 6)), deps);
    expect(seen).toEqual([]);
    const out = await runScheduledBriefs(db, new Date(Date.UTC(2026, 0, 1, 7)), deps);
    expect(out.find((o) => o.app === app.id)?.ok).toBe(true);
    expect((await latestBrief(db, key, 0)).body.brief).not.toBeNull();
  });
});
