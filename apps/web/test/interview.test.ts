import { beforeAll, describe, expect, it } from 'vitest';
import { actLayer, validateSkill, type Skill } from '@entoli/sdk/skill';
import { memoryDb, type DB } from '@/db';
import { createApp, getApp, saveSkill, skillOf, upsertUser } from '@/lib/apps';
import { classify } from '@/lib/classify';
import { answer, applyToSkill, contextOf, currentQuestion, startState } from '@/lib/interview';
import { answerInterview, getInterview, startInterview } from '@/lib/interview-store';
import { balance } from '@/lib/credits';
import raw from '../../../examples/notes-app/entoli.skill.json';

const notes = raw as unknown as Skill;
let db: DB;
beforeAll(async () => { db = await memoryDb(); });

const shop: Skill = { entoli: '0.1', app: { name: 'Corner Shop' }, layer: 'L2', mode: 'voice', map: [{ id: 'catalog', kind: 'screen', title: 'Products', path: '/' }, { id: 'cart', kind: 'screen', title: 'Cart', path: '/cart' }], knowledge: [], acts: [
  { name: 'cart.add', title: 'Add to cart', phrases: ['add to cart'], radius: 'self', undo: true },
  { name: 'checkout.pay', title: 'Checkout', phrases: ['checkout', 'pay now'], radius: 'external' },
  { name: 'product.search', title: 'Search products', phrases: ['find', 'search products'], radius: 'self', undo: true },
] };
const game: Skill = { entoli: '0.1', app: { name: 'Blocks' }, layer: 'L1', mode: 'voice', map: [{ id: 'play', kind: 'screen', title: 'Play', path: '/' }], knowledge: [], acts: [
  { name: 'game.pause', title: 'Pause', phrases: ['pause'], radius: 'self', undo: true }, { name: 'level.restart', title: 'Restart level', phrases: ['restart level'], radius: 'self' },
  { name: 'score.show', title: 'Show leaderboard', phrases: ['leaderboard', 'high score'], radius: 'self', undo: true },
] };

describe('what kind of app is it', () => {
  it('reads the category from the features, screens and dependencies', () => {
    expect(classify({ skill: notes }).category).toBe('productivity');
    expect(classify({ skill: shop }).category).toBe('ecommerce');
    expect(classify({ skill: game, deps: ['phaser'] })).toMatchObject({ category: 'game', label: 'Game' });
    expect(classify({ text: 'people book a haircut appointment and can reschedule it' }).category).toBe('booking');
    expect(classify({ skill: null }).category).toBe('general');
  });
});

describe('the interview', () => {
  it('asks different, specific questions for different kinds of app', () => {
    const s1 = startState(shop);
    const s2 = startState(game);
    const asks = (s: ReturnType<typeof startState>) => s.topics.map((t) => t.ask).join(' ');
    expect(asks(s1)).toMatch(/buy by voice/);
    expect(asks(s1)).not.toMatch(/pause/);
    expect(asks(s2)).toMatch(/"pause", "resume" and "restart"/);
    expect(asks(s2)).not.toMatch(/buy by voice/);
    // From the code: each feature, by name, where it was found.
    expect(startState(notes, { sources: { 'note.delete': [{ file: 'src/App.tsx', line: 177 }] } }).topics.find((t) => t.id === 'act:note.delete')!.ask).toBe('I found "Delete note" in src/App.tsx. What does it do for the person, and can it be undone afterwards?');
  });

  it('starts with what the app is for, then its category, and the context bar fills but never passes 99%', async () => {
    let s = startState(shop);
    expect(s.context).toBe(0);
    expect(currentQuestion(s)).toMatch(/^In a sentence or two: what is Corner Shop for/);
    s = await answer(s, 'A small online shop for local bakeries. People order bread for pickup.');
    expect(s.current).toBe('cat:buy-by-voice');
    expect(currentQuestion(s)).toMatch(/^(Got it|Thanks, that helps|Understood|Clear|Good to know)\. Should people be able to buy by voice/);
    expect(s.context).toBeGreaterThan(0);
    let guard = 0;
    while (s.current && guard++ < 60) s = await answer(s, 'It removes it from the list and it can be restored from the trash.');
    expect(s.current).toBeNull();
    expect(s.context).toBe(99);
  });

  it('a skipped question counts a little, and says so kindly', async () => {
    let s = startState(notes);
    s = await answer(s, "I don't know");
    expect(s.answered.purpose).toBeNull();
    expect(currentQuestion(s)).toMatch(/^No problem, we can come back to it\./);
    expect(contextOf(s)).toBeGreaterThan(0);
  });

  it('a vague start is reclassified from what the person says', async () => {
    let s = startState(null);
    expect(s.classification.category).toBe('general');
    s = await answer(s, 'It is a fitness app: people log their workout and meals every day.');
    expect(s.classification.category).toBe('health');
    expect(s.topics.some((t) => t.id === 'cat:logging')).toBe(true);
  });

  it('what is learned goes into the skill, and only makes it stricter', async () => {
    let s = startState(notes);
    const to = async (id: string, a: string) => { s = { ...s, current: id }; s = await answer(s, a); };
    await to('purpose', 'Quick notes for field researchers.');
    await to('act:note.delete', 'It deletes the note permanently, it cannot be undone.');
    await to('act:note.tag', 'Adds a tag, and it can be undone.');
    await to('act:note.create', 'Creates a note and shares it with the team.');
    await to('cannot', "It can't export to PDF, sync with Evernote, or print");
    const next = applyToSkill(notes, s);
    expect(validateSkill(next).ok).toBe(true);
    const act = (n: string) => next.acts.find((a) => a.name === n)!;
    expect(act('note.delete').undo).toBeUndefined();          // was undoable in the code; the owner says it is not
    expect(act('note.create').radius).toBe('other-person');    // reaches the team
    expect(act('note.delete').description).toBe('It deletes the note permanently, it cannot be undone.');
    expect(next.knowledge.find((k) => k.topic === 'about: what is this app')!.answer).toBe('Quick notes for field researchers.');
    expect(next.knowledge.filter((k) => k.topic.startsWith('cannot:')).map((k) => k.answer)).toEqual(["No. Fieldnotes can't export to PDF.", "No. Fieldnotes can't sync with Evernote.", "No. Fieldnotes can't print."]);
    // An answer never loosens: "it can be undone" on an act without undo leaves it without undo.
    const strict = applyToSkill({ ...notes, acts: notes.acts.map((a) => (a.name === 'note.tag' ? { ...a, undo: undefined } : a)) }, s);
    expect(strict.acts.find((a) => a.name === 'note.tag')!.undo).toBeUndefined();
    expect(actLayer(next, act('note.tag'))).toBe(actLayer(notes, notes.acts.find((a) => a.name === 'note.tag')!));
  });

  it('a model can read a long answer that covers several topics, and phrase the next question', async () => {
    let s = startState(shop);
    s = await answer(s, 'Bakery shop for locals; mostly older people who order by phone today. No buying by voice please.', {
      brain: async () => ({ profile: { audience: 'older locals who order by phone' }, alsoAnswered: ['audience', 'cat:buy-by-voice'], nextQuestion: 'Since your customers are used to the phone, how do they usually pick their bread: by name, or by what is fresh today?' }),
    });
    expect(s.answered.audience).toBeTruthy();
    expect(s.answered['cat:buy-by-voice']).toBeTruthy();
    expect(s.profile.audience).toBe('older locals who order by phone');
    expect(currentQuestion(s)).toMatch(/^Since your customers are used to the phone/);
  });
});

describe('stored, charged, written into the skill', () => {
  it('each answer spends tokens (twice for a Layer 2 app) and updates the draft skill', async () => {
    const u = await upsertUser(db, { githubId: `iv${Math.random()}`, login: `iv${Math.random().toString(36).slice(2, 7)}` });
    const { app } = await createApp(db, u.id, { name: 'Fieldnotes' });
    await saveSkill(db, u.id, app.id, { ...notes, layer: 'L2' }, 'draft');
    const get = async () => (await getApp(db, u.id, app.id))!;
    const { question } = await startInterview(db, await get());
    expect(question).toMatch(/what is Fieldnotes for/);
    const r = await answerInterview(db, await get(), 'Notes for researchers in the field.', { brain: null, via: 'voice' });
    expect(r.state.turns[0]).toMatchObject({ via: 'voice', a: 'Notes for researchers in the field.' });
    const { COSTS } = await import('@/lib/credits');
    expect(await balance(db, u.id)).toBe(-2 * COSTS.interviewTurn);
    expect(skillOf(await get())!.knowledge.some((k) => k.answer === 'Notes for researchers in the field.')).toBe(true);
    expect((await getInterview(db, app.id))!.context).toBe(r.state.context);
  });
});

describe('no question asked twice in other words', () => {
  it('"what do people do most" also answers "the one thing by voice"', async () => {
    let s = startState(notes);
    s = await answer(s, 'Notes for the field.');
    expect(s.current).toBe('cat:capture');
    s = await answer(s, 'Adding a note, by far.');
    expect(s.answered['top-task']).toBe('Adding a note, by far.');
    expect(s.profile.topTask).toBe('Adding a note, by far.');
    let asked = [s.current];
    while (s.current) { s = await answer(s, 'skip'); asked.push(s.current); }
    expect(asked).not.toContain('top-task');
  });
});
