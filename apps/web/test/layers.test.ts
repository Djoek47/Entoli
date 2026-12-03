import { beforeAll, describe, expect, it } from 'vitest';
import { validateSkill, type Skill } from '@entoli/sdk/skill';
import { memoryDb, type DB } from '@/db';
import { createApp, upsertUser } from '@/lib/apps';
import { fitVoice, LEVELS, parseLevel } from '@/lib/layers';
import { parseAnswers, skillForAnswers } from '@/lib/integration';
import raw from '../../../examples/notes-app/entoli.skill.json';

let db: DB;
beforeAll(async () => { db = await memoryDb(); });
const skill = raw as unknown as Skill;

describe('three layers, two voices', () => {
  it('an app can be Layer 1, 2 or 3; Layers 2 and 3 always have a voice', async () => {
    const u = await upsertUser(db, { githubId: 'ly1', login: 'lee' });
    const { app: l3 } = await createApp(db, u.id, { name: 'Concierge', level: 'L3', voice: 'max' });
    expect(l3).toMatchObject({ level: 'L3', voice: 'max' });
    const { app: l2 } = await createApp(db, u.id, { name: 'Deep', level: 'L2', voice: 'text' });
    expect(l2).toMatchObject({ level: 'L2', voice: 'voice' }); // text becomes Base
    const { app: l1 } = await createApp(db, u.id, { name: 'Menus', level: 'L1', voice: 'text' });
    expect(l1).toMatchObject({ level: 'L1', voice: 'text' });
    expect([parseLevel('L3'), parseLevel('nope'), fitVoice('L3', 'text'), fitVoice('L1', 'max')]).toEqual(['L3', 'L1', 'voice', 'max']);
  });

  it('the deeper the layer, the deeper (and dearer) the interview', () => {
    expect(LEVELS.map((l) => l.interviewWeight)).toEqual([1, 2, 3]);
    expect(LEVELS.map((l) => l.voices.includes('text'))).toEqual([true, false, false]);
  });

  it('preparing changes: Layer 3 with Max gives a valid skill; text on Layer 3 becomes Base', () => {
    const a = parseAnswers({ features: ['note.create', 'note.search'], layer: 'L3', mode: 'text' }, skill);
    if ('error' in a) throw new Error(a.error);
    expect(a).toMatchObject({ layer: 'L3', mode: 'voice' });
    const out = skillForAnswers(skill, { ...a, mode: 'max' });
    expect(out).toMatchObject({ layer: 'L3', mode: 'max' });
    expect(validateSkill(out).ok).toBe(true);
  });
});
