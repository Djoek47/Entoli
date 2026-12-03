import { describe, expect, it } from 'vitest';
import { Entoli, type Timers } from '@entoli/sdk';
import { validateSkill } from '@entoli/sdk/skill';
import { HOME_SKILL, spokenRepo } from '@/lib/home-skill';
import { STUDIO_SKILL } from '@/lib/studio-skill';

const timers: Timers = { now: () => 0, set: () => 0, clear: () => {} };
function bar() {
  const e = new Entoli({ skill: HOME_SKILL, layer: 'L1', timers });
  const ran: { act: string; slots: Record<string, unknown> }[] = [];
  e.register('home.open', { app: { type: 'choice', options: () => [{ value: 'a1', label: 'Fieldnotes' }, { value: 'a2', label: 'Corner Shop' }] } }, (s) => { ran.push({ act: 'home.open', slots: s }); });
  for (const n of ['home.connect', 'home.start', 'home.billing', 'home.buy']) e.register(n, {}, (s) => { ran.push({ act: n, slots: s }); });
  return { e, ran };
}

describe('the dashboard home, by voice, on the device', () => {
  it('understands what people say to open, connect, start and pay', async () => {
    const said = async (t: string) => { const { e } = bar(); return e.hear(t, { channel: 'voice' }); };
    expect(await said('open corner shop')).toMatchObject({ act: 'home.open' });
    expect((await said('open corner shop')).args?.[0]).toMatchObject({ display: 'Corner Shop' });
    const c = await said('connect my repo acme slash shop with layer two');
    expect(c.act).toBe('home.connect');
    expect(await said('build a new app: a booking app for barbers')).toMatchObject({ act: 'home.start' });
    expect(await said('show my tokens')).toMatchObject({ act: 'home.billing' });
    expect((await said('how many tokens do I have?')).message).toMatch(/Tokens pay for/);
    const buy = await said('buy tokens');
    expect(buy.act).toBe('home.buy');
    expect(['confirm', 'exact']).toContain(buy.phase);   // spending money always asks
  });

  it('answers questions about layers and modes from its knowledge', async () => {
    const { e } = bar();
    expect((await e.hear('what is the difference between text mode and voice mode?')).message).toMatch(/In text mode people type/);
  });

  it('turns a spoken repository into owner/name', () => {
    expect(spokenRepo('acme slash corner dash shop')).toBe('acme/corner-shop');
    expect(spokenRepo('the repo acme / shop.')).toBe('acme/shop');
  });

  it('both skills are valid and no two acts share a phrase', () => {
    for (const s of [HOME_SKILL, STUDIO_SKILL]) {
      expect(validateSkill(s).ok).toBe(true);
      const seen = new Map<string, string>();
      for (const a of s.acts) for (const p of a.phrases) { expect(seen.get(p), `"${p}" in ${seen.get(p)} and ${a.name}`).toBeUndefined(); seen.set(p, a.name); }
    }
  });
});

describe('the website, by voice or typing', () => {
  it('goes to any section, answers questions about modes and layers, and is honest about native apps', async () => {
    const { SITE_SKILL } = await import('@/lib/site-skill');
    const e = new Entoli({ skill: SITE_SKILL, layer: 'L1', timers });
    for (const a of SITE_SKILL.acts) e.register(a.name, {}, () => null, { undo: () => {} });
    const s = await e.hear('show me pricing', { channel: 'voice' });
    expect(s).toMatchObject({ act: 'site.go' });
    expect(s.args?.[0]).toMatchObject({ display: 'Pricing' });
    e.reset();
    expect((await e.hear('take me to the layers')).args?.[0]).toMatchObject({ display: 'Layers' });
    e.reset();
    expect((await e.hear('what is the difference between base and max?')).message).toMatch(/speaks back/);
    e.reset();
    expect((await e.hear('what are the layers?')).message).toMatch(/Layer 3, Full control/);
    e.reset();
    expect((await e.hear('does it work for an ios app?')).can).toBe(false);
    expect(validateSkill(SITE_SKILL).ok).toBe(true);
  });
});
