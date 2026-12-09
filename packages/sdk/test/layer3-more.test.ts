import { describe, expect, it } from 'vitest';
import { Entoli, type ApprovalRequest, type RemoteResolver, type Timers } from '../src/index.js';
import { validateSkill, type Skill } from '../src/skill.js';

/** A household app (ChoreMaxx-like): a calendar with a free-slot finder, chores, a reward shop. */
const skill = {
  entoli: '0.1', app: { name: 'Home' }, layer: 'L3', mode: 'max', knowledge: [],
  map: [{ id: 'calendar', kind: 'screen', title: 'Calendar', path: '/calendar' }, { id: 'chores', kind: 'screen', title: 'Chores', path: '/chores' }],
  acts: [
    { name: 'slot.find', title: 'Find a free slot', screen: 'calendar', phrases: ['find a free slot', 'find a slot'], radius: 'self', slots: {} },
    { name: 'slot.book', title: 'Book the slot', screen: 'calendar', phrases: ['book it', 'book the slot'], radius: 'self', undo: true,
      slots: { time: { type: 'freeText', required: true, label: 'Time' } } },
    { name: 'chore.move', title: 'Move a chore', screen: 'chores', phrases: ['move the chores', 'move a chore'], radius: 'self', undo: true,
      slots: { day: { type: 'choice', required: true, label: 'Day', options: [{ value: 'today', label: 'Today' }, { value: 'tomorrow', label: 'Tomorrow' }] } } },
    { name: 'reward.buy', title: 'Buy a reward', screen: 'chores', phrases: ['buy a reward', 'redeem a reward'], radius: 'self', undo: true,
      roles: { approve: ['parent'] }, slots: {} },
    { name: 'member.remove', title: 'Remove a member', phrases: ['remove a member'], radius: 'other-person', roles: { ask: ['parent'] }, slots: {} },
  ],
} as unknown as Skill;

function app(opts: { role?: string; resolver?: RemoteResolver; noSlot?: boolean } = {}) {
  const queue: (() => void)[] = [];
  const timers: Timers = { now: () => 0, set: (fn) => { queue.push(fn); return queue.length; }, clear: () => {} };
  const log: string[] = [];
  const sent: ApprovalRequest[] = [];
  const e = new Entoli({ skill, timers, ...(opts.role ? { role: opts.role } : {}), ...(opts.resolver ? { resolver: opts.resolver } : {}), requestApproval: (r) => { sent.push(r); } });
  e.register('slot.find', {}, () => { log.push('find'); return opts.noSlot ? { time: null } : { time: 'Thursday 16:00' }; }, { readOnly: true });
  e.register('slot.book', { time: 'freeText' }, (s) => { log.push(`book:${String(s.time)}`); }, { undo: () => { log.push('unbook'); } });
  e.register('chore.move', { day: 'choice' }, (s) => { log.push(`move:${String(s.day)}`); }, { undo: () => { log.push('unmove'); } });
  e.register('reward.buy', {}, () => { log.push('buy'); }, { undo: () => { log.push('unbuy'); } });
  e.register('member.remove', {}, () => { log.push('remove'); });
  const tick = async () => { while (queue.length) queue.shift()!(); await new Promise((r) => setTimeout(r, 0)); };
  return { e, log, sent, tick };
}

describe('Layer 3: results between steps', () => {
  it('"find a free slot, then book it": the booking takes the time the lookup found', async () => {
    const { e, log, tick } = app();
    const s = await e.hear('find a free slot, then book it', { channel: 'voice' });
    expect(s.phase).toBe('hold');
    expect(s.plan![1]!.args).toEqual([expect.objectContaining({ name: 'time', display: 'from step 1' })]);
    await tick();
    expect(log).toEqual(['find', 'book:Thursday 16:00']);
    expect(e.state.plan![1]!.summary).toMatch(/Thursday 16:00/);
  });

  it('stops honestly when the lookup found nothing', async () => {
    const { e, log, tick } = app({ noSlot: true });
    await e.hear('find a free slot, then book it', { channel: 'voice' });
    await tick();
    expect(e.state.phase).toBe('error');
    expect(e.state.message).toMatch(/step 1 found nothing to use for Time/);
    expect(log).toEqual(['find']);
  });

  it('the AI can refer to an earlier step ("@1.time"); a reference forward is ignored', async () => {
    const resolver: RemoteResolver = async () => ({ act: null, say: 'Finding a slot, then booking it.', steps: [{ act: 'slot.find' }, { act: 'slot.book', slots: { time: '@1.time' } }] });
    const { e, log } = app({ resolver });
    const s = await e.hear('get me a time with the dentist', { channel: 'voice' });
    expect(s.phase).toBe('confirm');
    await e.confirm();
    expect(log).toEqual(['find', 'book:Thursday 16:00']);
  });
});

describe('Layer 3: the AI asks, then carries on', () => {
  it('a question instead of a plan; the answer goes back with the conversation and the plan follows', async () => {
    const seen: unknown[] = [];
    const resolver: RemoteResolver = async (req) => {
      seen.push(req.context);
      return req.context ? { act: null, say: 'Moving them to tomorrow.', steps: [{ act: 'chore.move', slots: { day: 'tomorrow' } }, { act: 'slot.find' }] } : { act: null, ask: 'Today or tomorrow?' };
    };
    const { e, log } = app({ resolver });
    const q = await e.hear('sort out the chores', { channel: 'voice' });
    expect(q).toMatchObject({ phase: 'ask', reply: 'Today or tomorrow?' });
    const plan = await e.hear('tomorrow', { channel: 'voice' });
    expect(seen[1]).toEqual([{ said: 'sort out the chores', asked: 'Today or tomorrow?' }]);
    expect(plan.phase).toBe('confirm');
    await e.confirm();
    expect(log).toEqual(['move:tomorrow', 'find']);
  });
});

describe('Layer 3: roles (a child asks, a parent says yes)', () => {
  it('a child\'s request is sent to a parent; nothing runs until a parent approves it on their device', async () => {
    const child = app({ role: 'child' });
    const s = await child.e.hear('buy a reward', { channel: 'voice' });
    expect(s).toMatchObject({ phase: 'confirm', approval: 'parent' });
    await child.e.confirm();
    expect(child.e.state.phase).toBe('waiting');
    expect(child.log).toEqual([]);
    expect(child.sent[0]).toMatchObject({ by: 'child', approvers: ['parent'], steps: [{ act: 'reward.buy' }] });

    const other = app({ role: 'child' });
    await other.e.approve(child.sent[0]!);
    expect(other.e.state.message).toMatch(/Only parent can say yes/);

    const parent = app({ role: 'parent' });
    await parent.e.approve(child.sent[0]!);
    expect(parent.log).toEqual(['buy']);
    expect(parent.e.state.phase).toBe('done');
  });

  it('a parent asking needs no one else\'s yes; someone who may not ask is refused', async () => {
    const parent = app({ role: 'parent' });
    expect((await parent.e.hear('buy a reward', { channel: 'voice' })).approval).toBeUndefined();
    const child = app({ role: 'child' });
    expect(await child.e.hear('remove a member', { channel: 'voice' })).toMatchObject({ phase: 'blocked', message: 'Only parent can remove a member.' });
  });

  it('roles are part of the skill and validated', () => {
    expect(validateSkill(skill).ok).toBe(true);
    const bad = { ...skill, acts: [{ ...skill.acts[0]!, roles: { approve: [] } }] };
    expect(validateSkill(bad).ok).toBe(false);
  });
});

describe('Layer 3: briefs (the AI starts the conversation)', () => {
  it('a brief is a plan that waits for a yes, said out loud', async () => {
    const { e, log } = app();
    const s = e.brief({ say: 'Three chores are overdue. Shall I move them to tomorrow?', steps: [{ act: 'chore.move', slots: { day: 'tomorrow' } }] });
    expect(s).toMatchObject({ phase: 'confirm', reply: 'Three chores are overdue. Shall I move them to tomorrow?', channel: 'voice', via: 'model' });
    await e.hear('yes', { channel: 'voice' });
    expect(log).toEqual(['move:tomorrow']);
  });

  it('the AI writes the brief from the app\'s facts', async () => {
    let facts: string[] | undefined;
    const resolver: RemoteResolver = async (req) => { facts = req.facts; return { act: null, say: 'Sam has 4 chores overdue. Move them to tomorrow?', steps: [{ act: 'chore.move', slots: { day: 'tomorrow' } }] }; };
    const { e } = app({ resolver });
    const s = await e.briefFrom(['Sam: 4 chores overdue', 'Maya: all done']);
    expect(facts).toEqual(['Sam: 4 chores overdue', 'Maya: all done']);
    expect(s.phase).toBe('confirm');
  });
});

describe('"Undo all of that"', () => {
  it('undoes the last thing done, a whole plan included', async () => {
    const { e, log, tick } = app();
    await e.hear('find a free slot, then book it', { channel: 'voice' });
    await tick();
    const s = await e.hear('undo all of that', { channel: 'voice' });
    expect(log.at(-1)).toBe('unbook');
    expect(s.message).toMatch(/^Undone:/);
    expect((await e.hear('undo that', { channel: 'voice' })).message).toBe('There is nothing to undo.');
  });
});

describe('briefs on a schedule, approvals through Entoli', () => {
  it('writes a brief when the last one is older than the interval, once', async () => {
    let calls = 0;
    const resolver: RemoteResolver = async () => { calls++; return { act: null, say: 'Two chores are overdue. Move them?', steps: [{ act: 'chore.move', slots: { day: 'tomorrow' } }] }; };
    const { e } = app({ resolver });
    const mem: Record<string, string> = {};
    const storage = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v; } };
    const stop = e.briefEvery({ hours: 24, facts: () => ['2 overdue'], storage });
    await new Promise((r) => setTimeout(r, 0));
    expect(calls).toBe(1);
    expect(e.state.phase).toBe('confirm');
    e.reset();
    const stop2 = e.briefEvery({ hours: 24, facts: () => ['2 overdue'], storage });
    await new Promise((r) => setTimeout(r, 0));
    expect(calls).toBe(1); // already briefed within 24 hours
    stop(); stop2();
  });

  it('with a key, a child\'s request goes to Entoli, and an approval decided in the dashboard runs here', async () => {
    const posted: unknown[] = [];
    const f = (async (url: string, init?: RequestInit) => {
      if (String(url).endsWith('/api/intent')) return new Response(JSON.stringify({ act: 'reward.buy', slots: {} }), { status: 200 });
      if (init?.method === 'POST') { posted.push(JSON.parse(String(init.body))); return new Response('{}', { status: 201 }); }
      return new Response(JSON.stringify({ decided: [{ ...(posted[0] as object), approved: true }] }), { status: 200 });
    }) as typeof fetch;
    const log: string[] = [];
    const e = new Entoli({ skill, key: 'ek_test_x', fetch: f, role: 'child', timers: { now: () => 0, set: () => 0, clear: () => {} } });
    e.register('reward.buy', {}, () => { log.push('buy'); }, { undo: () => {} });
    await e.hear('buy a reward', { channel: 'voice' });
    await e.confirm();
    expect(e.state.phase).toBe('waiting');
    expect(posted[0]).toMatchObject({ by: 'child', approvers: ['parent'] });
    expect(await e.syncApprovals()).toBe(1);
    expect(log).toEqual(['buy']);
  });

  it('a parent\'s device lists what waits for them, and their yes runs it there', async () => {
    const req = { id: 'r1', by: 'child', approvers: ['parent'], said: 'buy a reward', summary: 'Buy a reward', steps: [{ act: 'reward.buy', values: {} }] };
    let decided: unknown = null;
    const f = (async (url: string, init?: RequestInit) => {
      const u = String(url);
      if (u.includes('?pending=parent')) return new Response(JSON.stringify({ pending: decided ? [] : [req] }), { status: 200 });
      if (u.endsWith('/api/approvals/decide')) { decided = JSON.parse(String(init?.body)); return new Response('{}', { status: 200 }); }
      return new Response(JSON.stringify({ decided: decided ? [{ ...req, approved: true }] : [] }), { status: 200 });
    }) as typeof fetch;
    const log: string[] = [];
    const e = new Entoli({ skill, key: 'ek_test_x', fetch: f, role: 'parent', timers: { now: () => 0, set: () => 0, clear: () => {} } });
    e.register('reward.buy', {}, () => { log.push('buy'); }, { undo: () => {} });
    expect((await e.pendingApprovals()).length).toBe(1);
    expect(e.state.requests?.length).toBe(1);
    await e.hear('yes', { channel: 'voice' });
    expect(decided).toEqual({ id: 'r1', approve: true, role: 'parent' });
    expect(log).toEqual(['buy']);
  });

  it('a device picks up the brief Entoli wrote on schedule, once', async () => {
    const f = (async (url: string) => new Response(JSON.stringify({ brief: String(url).includes('since=0') ? { say: 'Two chores are overdue. Move them?', steps: [{ act: 'chore.move', slots: { day: 'tomorrow' } }], at: 5 } : null }), { status: 200 })) as typeof fetch;
    const e = new Entoli({ skill, key: 'ek_test_x', fetch: f, timers: { now: () => 0, set: () => 0, clear: () => {} } });
    e.register('chore.move', {}, () => {});
    const mem: Record<string, string> = {};
    const storage = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v; } };
    expect(await e.pickUpBrief(storage)).toBe(true);
    expect(e.state.phase).toBe('confirm');
    e.reset();
    expect(await e.pickUpBrief(storage)).toBe(false);
  });
});
