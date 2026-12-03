import { describe, expect, it } from 'vitest';
import type { Skill } from '@entoli/sdk/skill';
import { checkPhrases } from '../src/index.js';

/** A stand-in browser: after a sentence is sent, the card shows `steps(sentence)` plan steps. */
function fakeBrowser(steps: (said: string) => number) {
  const clicks: string[] = [];
  const browser = {
    async newPage() {
      let said = '';
      const loc = (sel: string) => {
        const one = {
          async waitFor() {}, async fill(v: string) { said = v; }, async press() {}, async click() { clicks.push(sel); },
          async getAttribute() { return 'confirm'; }, async textContent() { return ''; },
          async count() { return sel.includes('entoli-step') ? steps(said) : sel.includes('Not that') ? 1 : 1; },
        };
        return { ...one, first: () => one };
      };
      return { goto: async () => {}, locator: loc, close: async () => {} };
    },
  };
  return { browser, clicks };
}

const skill = {
  entoli: '0.1', app: { name: 'Day' }, layer: 'L3', mode: 'voice', map: [], knowledge: [],
  acts: [
    { name: 'a.one', title: 'One', phrases: ['do one'], radius: 'self', undo: true },
    { name: 'a.two', title: 'Two', phrases: ['do two'], radius: 'self', undo: true },
  ],
} as unknown as Skill;

describe('the sandbox checks plans on Layer 3', () => {
  it('says two features in one sentence and expects one plan with both steps; then cancels', async () => {
    const { browser, clicks } = fakeBrowser((said) => (said === 'do one and do two' ? 2 : 0));
    const r = await checkPhrases(skill, 'http://app', browser as never, { run: false });
    const plan = r.find((x) => x.act === 'plan')!;
    expect(plan).toMatchObject({ phrase: 'do one and do two', status: 'ok', got: '2 steps' });
    expect(clicks.filter((c) => c.includes('Not that')).length).toBeGreaterThan(0);
  });

  it('flags a sentence that did not become a plan', async () => {
    const { browser } = fakeBrowser(() => 0);
    const r = await checkPhrases(skill, 'http://app', browser as never, { run: false });
    expect(r.find((x) => x.act === 'plan')).toMatchObject({ status: 'not-understood', reason: 'it did not become a plan' });
  });

  it('Layer 1 and 2 apps are not asked for plans', async () => {
    const { browser } = fakeBrowser(() => 2);
    const r = await checkPhrases({ ...skill, layer: 'L2' } as Skill, 'http://app', browser as never, { run: false });
    expect(r.find((x) => x.act === 'plan')).toBeUndefined();
  });
});
