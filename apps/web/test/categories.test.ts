import { describe, expect, it } from 'vitest';
import { validateSkill, type Skill } from '@entoli/sdk/skill';
import { CATEGORIES, classify } from '@/lib/classify';
import { answer, applyToSkill, currentQuestion, setCategory, startState } from '@/lib/interview';
import raw from '../../../examples/notes-app/entoli.skill.json';

const skill = raw as unknown as Skill;

// One made-up app per category, described the way an owner would describe it.
const FAKE: Record<string, string> = {
  ecommerce: 'A shop selling sneakers: people browse products, add to cart and checkout with a discount code.',
  restaurant: 'Our pizzeria app: see the menu, order a pizza for delivery or takeaway, reserve a table.',
  booking: 'A salon app to book an appointment with a stylist, pick a time slot, reschedule or cancel.',
  social: 'A social app to post photos, follow friends, like and comment on their feed.',
  messaging: 'A chat app: send a message, start a group conversation, reply in threads, mute a chat.',
  productivity: 'A task manager with projects, todos, due dates, reminders and a kanban board.',
  media: 'A music player: play a song, pause, skip to the next track, build playlists, podcasts too.',
  game: 'A puzzle game with levels, a score, a leaderboard; pause, restart the level, change difficulty.',
  dashboard: 'An analytics dashboard: charts, metrics, filter the report by date, export a table.',
  finance: 'A budgeting app: track expenses, transfer money between accounts, see the balance and invoices.',
  health: 'A fitness tracker: log a workout, count calories, track sleep and steps, set a health goal.',
  education: 'A learning app with courses, lessons, quizzes, flashcards and the student grade.',
  travel: 'Book a flight and a hotel, see the itinerary, check in, the trip with boarding passes.',
  crm: 'A CRM for sales: leads, contacts, deals in a pipeline, log a call, follow up with a customer.',
  devtool: 'A deploy tool: deploy a build, read logs, roll back, manage the repository and the API keys.',
  marketplace: 'A marketplace where sellers list items and buyers make an offer; listings and seller reviews.',
};

describe('every kind of app is doable', () => {
  it('covers every category with a made-up app', () => {
    expect(Object.keys(FAKE).sort()).toEqual(CATEGORIES.map((c) => c.id).filter((c) => c !== 'general').sort());
  });

  for (const c of CATEGORIES) {
    it(`${c.label}: classified, interviewed to the end, the skill stays valid`, async () => {
      if (FAKE[c.id]) expect(classify({ text: FAKE[c.id] }).category).toBe(c.id);
      let s = setCategory(startState(skill), c.id);
      expect(s.classification.category).toBe(c.id);
      for (const q of c.questions) expect(s.topics.some((t) => t.id === `cat:${q.id}`)).toBe(true);
      let turns = 0;
      while (s.current && turns++ < 80) {
        expect(currentQuestion(s)).toBeTruthy();
        s = await answer(s, turns % 5 === 0 ? 'skip' : 'It is used daily by our customers; deleting cannot be undone.');
      }
      expect(s.current).toBeNull();
      expect(s.context).toBeGreaterThan(0);
      expect(s.context).toBeLessThanOrEqual(99);
      expect(validateSkill(applyToSkill(skill, s)).ok).toBe(true);
    });
  }

  it('changing the category keeps what was answered and swaps the open questions', async () => {
    let s = startState(skill);
    s = await answer(s, 'A notes app for writers.');
    const answered = Object.keys(s.answered);
    s = setCategory(s, 'game');
    for (const id of answered) expect(s.answered).toHaveProperty(id);
    expect(s.classification.evidence).toEqual(['chosen by you']);
    expect(s.topics.filter((t) => t.kind === 'category' && !(t.id in s.answered)).every((t) => CATEGORIES.find((c) => c.id === 'game')!.questions.some((q) => `cat:${q.id}` === t.id))).toBe(true);
  });
});

describe('the category, by voice', () => {
  it('"set the category to game" picks the category', async () => {
    const { Entoli } = await import('@entoli/sdk');
    const { STUDIO_SKILL } = await import('@/lib/studio-skill');
    const timers = { now: () => 0, set: () => 0, clear: () => {} };
    for (const [t, want] of [['this app is a game', 'game'], ['my app is an online store', 'ecommerce'], ['set the category to game', 'game'], ['change the category to online store', 'ecommerce'], ['category dashboard', 'dashboard'], ['change the type of app to finance', 'finance']] as const) {
      const e = new Entoli({ skill: STUDIO_SKILL, layer: 'L1', timers });
      e.register('studio.category', { category: 'choice' }, () => {}, { undo: () => {} });
      const r = await e.hear(t, { channel: 'voice' });
      expect(r.act, t).toBe('studio.category');
      expect((r.args?.[0] as { value?: string }).value, t).toBe(want);
    }
  });
});
