import { describe, expect, it, vi } from 'vitest';
import { Entoli, type RemoteResolver, type Timers } from '../src/index.js';
import type { Skill } from '../src/skill.js';

/** A small app: a calendar, reminders, maps and messages, each on its own screen. */
const skill = {
  entoli: '0.1', app: { name: 'Day' }, layer: 'L3', mode: 'voice', knowledge: [],
  map: [
    { id: 'calendar', kind: 'screen', title: 'Calendar', path: '/calendar' },
    { id: 'reminders', kind: 'screen', title: 'Reminders', path: '/reminders' },
    { id: 'maps', kind: 'screen', title: 'Maps', path: '/maps' },
    { id: 'messages', kind: 'screen', title: 'Messages', path: '/messages' },
  ],
  acts: [
    { name: 'appointment.book', title: 'Book an appointment', screen: 'calendar', phrases: ['book', 'book an appointment'], radius: 'self', undo: true,
      slots: { who: { type: 'choice', required: true, label: 'With', options: [{ value: 'maya', label: 'Maya' }, { value: 'sam', label: 'Sam' }] } } },
    { name: 'reminder.set', title: 'Set a reminder', screen: 'reminders', phrases: ['remind me', 'set a reminder'], radius: 'self', undo: true, slots: {} },
    { name: 'route.save', title: 'Save the route', screen: 'maps', phrases: ['save the route', 'save route'], radius: 'self', undo: true, slots: {} },
    { name: 'message.send', title: 'Send a message', screen: 'messages', phrases: ['send a message', 'message', 'text'], radius: 'external', slots: {} },
  ],
} as unknown as Skill;

function app(opts: { layer?: 'L2' | 'L3'; resolver?: RemoteResolver; fail?: string } = {}) {
  const queue: (() => void)[] = [];
  const timers: Timers = { now: () => 0, set: (fn) => { queue.push(fn); return queue.length; }, clear: () => {} };
  const log: string[] = [];
  const navigate = vi.fn((s: { id: string }) => { log.push(`go:${s.id}`); });
  const e = new Entoli({ skill, timers, navigate, ...(opts.layer ? { layer: opts.layer } : {}), ...(opts.resolver ? { resolver: opts.resolver } : {}) });
  for (const a of skill.acts) {
    e.register(a.name, a.name === 'appointment.book' ? { who: 'choice' } : {}, (slots) => {
      if (opts.fail === a.name) throw new Error('the server said no');
      log.push(`run:${a.name}${slots.who ? `:${String(slots.who)}` : ''}`);
      return a.name;
    }, a.radius === 'external' ? {} : { undo: () => { log.push(`undo:${a.name}`); } });
  }
  const tick = async () => { while (queue.length) queue.shift()!(); await new Promise((r) => setTimeout(r, 0)); };
  return { e, log, navigate, tick };
}

describe('Layer 3: one sentence, a plan, under the contract', () => {
  it('runs every step in order, each on its own screen, then one Undo takes everything back, last first', async () => {
    const { e, log, tick } = app();
    const s = await e.hear('book Maya and remind me, then save the route', { channel: 'voice' });
    expect(s.phase).toBe('hold'); // every step is yours only and can be undone
    expect(s.plan!.map((p) => [p.act, p.status])).toEqual([['appointment.book', 'waiting'], ['reminder.set', 'waiting'], ['route.save', 'waiting']]);
    await tick();
    expect(log).toEqual(['go:calendar', 'run:appointment.book:maya', 'go:reminders', 'run:reminder.set', 'go:maps', 'run:route.save']);
    expect(e.state.phase).toBe('done');
    expect(e.state.plan!.every((p) => p.status === 'done')).toBe(true);
    const r = e.state.receipts[0]!;
    expect(r).toMatchObject({ act: 'plan', undoable: true });
    expect(await e.undo(r.id)).toBe(true);
    expect(log.slice(-3)).toEqual(['undo:route.save', 'undo:reminder.set', 'undo:appointment.book']);
  });

  it('a step that reaches outside the app makes the whole plan "do exactly this", bound to what was shown', async () => {
    const { e, log } = app();
    const s = await e.hear('book Sam and send a message', { channel: 'voice' });
    expect(s.phase).toBe('exact');
    expect(s.why).toMatch(/Send a message/);
    await e.confirm('not-what-was-shown');
    expect(e.state.phase).toBe('error');
    expect(log).toEqual([]);
    const again = await e.hear('book Sam and send a message', { channel: 'voice' });
    await e.confirm(again.fingerprint);
    expect(log).toEqual(['go:calendar', 'run:appointment.book:sam', 'go:messages', 'run:message.send']);
    expect(e.state.receipts[0]).toMatchObject({ act: 'plan', undoable: false }); // a message cannot be unsent
  });

  it('a plan the AI made always waits for a yes; steps it may not take are dropped', async () => {
    const resolver: RemoteResolver = async () => ({ act: null, say: 'Booking Maya and saving your route.', steps: [{ act: 'appointment.book', slots: { who: 'maya' } }, { act: 'shop.buy' }, { act: 'route.save' }] });
    const { e, log } = app({ resolver });
    const s = await e.hear('get me ready for friday', { channel: 'voice' });
    expect(s.phase).toBe('confirm');
    expect(s.via).toBe('model');
    expect(s.reply).toBe('Booking Maya and saving your route.');
    expect(s.plan!.map((p) => p.act)).toEqual(['appointment.book', 'route.save']);
    await e.confirm();
    expect(log).toEqual(['go:calendar', 'run:appointment.book:maya', 'go:maps', 'run:route.save']);
  });

  it('asks for what a step is missing, naming the step', async () => {
    const { e, tick, log } = app();
    const s = await e.hear('book an appointment and save the route', { channel: 'voice' });
    expect(s.phase).toBe('ask');
    expect(s.ask!.prompt).toMatch(/^Step 1, Book an appointment: With\?/);
    const after = await e.hear('Sam', { channel: 'voice' });
    expect(after.phase).toBe('hold');
    await tick();
    expect(log.filter((l) => l.startsWith('run:'))).toEqual(['run:appointment.book:sam', 'run:route.save']);
  });

  it('stops at the first failure and says what was done; what ran can still be undone', async () => {
    const { e, tick, log } = app({ fail: 'reminder.set' });
    await e.hear('book Maya and remind me, then save the route', { channel: 'voice' });
    await tick();
    expect(e.state.phase).toBe('error');
    expect(e.state.message).toMatch(/Stopped at step 2, Set a reminder: the server said no\. Done before it: Book an appointment · Maya\./);
    expect(e.state.plan!.map((p) => p.status)).toEqual(['done', 'failed', 'skipped']);
    expect(log).not.toContain('run:route.save');
    expect(await e.undo(e.state.receipts[0]!.id)).toBe(true);
    expect(log.at(-1)).toBe('undo:appointment.book');
  });

  it('plans on the device only when it understands every clause; otherwise one act, as before', async () => {
    const { e } = app();
    const s = await e.hear('book Maya and dance in the rain', { channel: 'voice' });
    expect(s.plan).toBeUndefined();
    expect(s.act).toBe('appointment.book');
  });

  it('Layer 2 apps never plan', async () => {
    const { e } = app({ layer: 'L2' });
    const s = await e.hear('book Maya and remind me, then save the route', { channel: 'voice' });
    expect(s.plan).toBeUndefined();
  });
});
