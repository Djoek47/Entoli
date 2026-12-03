import { describe, expect, it } from 'vitest';
import { Entoli, type Timers } from '../src/index.js';
import type { Skill } from '../src/skill.js';

const timers: Timers = { now: () => 0, set: () => 0, clear: () => {} };
const skill = {
  entoli: '0.1', app: { name: 'T' }, layer: 'L1', mode: 'text', map: [], knowledge: [],
  acts: [
    { name: 'kind.set', title: 'Kind of app', phrases: ['this app is a', 'my app is a', 'set the kind'], radius: 'self', undo: true,
      slots: { kind: { type: 'choice', required: true, options: [{ value: 'game' }, { value: 'store' }] } } },
    { name: 'chore.add', title: 'Add a chore', phrases: ['add a chore'], radius: 'self', undo: true,
      slots: { chore: { type: 'choice', required: true, options: [{ value: 'laundry' }, { value: 'dishes' }] } } },
    { name: 'pay', title: 'Pay', phrases: ['my bill is due', 'pay'], radius: 'external', undo: false, slots: {} },
  ],
} as unknown as Skill;
const hear = async (t: string) => {
  const e = new Entoli({ skill, layer: 'L1', timers });
  for (const n of ['kind.set', 'chore.add', 'pay']) e.register(n, n === 'pay' ? {} : n === 'kind.set' ? { kind: 'choice' } : { chore: 'choice' }, () => {}, { undo: () => {} });
  return e.hear(t, { channel: 'voice' });
};

describe('a statement the skill declared as a trigger', () => {
  it('"this app is a game" starts the act that declared it', async () => {
    const r = await hear('this app is a game');
    expect(r.act).toBe('kind.set');
    expect((r.args?.[0] as { value: string }).value).toBe('game');
    expect((await hear('my app is a store')).act).toBe('kind.set');
  });
  it('a remark that no act declared still asks for nothing', async () => {
    expect((await hear('the laundry is a lot')).act).toBeUndefined();
  });
  it('never starts something that leaves the app', async () => {
    expect((await hear('my bill is due')).act).toBeUndefined();
  });
});

describe('three layers, two voices', () => {
  it('Layer 3 is a layer; on it the AI answers every feature; Layers 2 and 3 need a voice', async () => {
    const { validateSkill, actLayer, aiLayer, speaksBack } = await import('../src/skill.js');
    const base = { ...skill, layer: 'L3', mode: 'voice' } as unknown as Skill;
    expect(validateSkill(base).ok).toBe(true);
    expect(actLayer(base, {})).toBe('L2');
    expect(actLayer({ layer: 'L1' }, {})).toBe('L1');
    expect([aiLayer('L1'), aiLayer('L2'), aiLayer('L3')]).toEqual([false, true, true]);
    expect(validateSkill({ ...base, mode: 'text' }).ok).toBe(false);
    expect(validateSkill({ ...base, layer: 'L2', mode: 'text' }).ok).toBe(false);
    expect(validateSkill({ ...base, layer: 'L1', mode: 'text' }).ok).toBe(true);
    expect(validateSkill({ ...base, mode: 'max' }).ok).toBe(true);
    expect([speaksBack('voice'), speaksBack('max')]).toEqual([false, true]);
  });
});
