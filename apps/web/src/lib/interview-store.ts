/**
 * The interview, stored: one per app. Each answer costs tokens (a Layer 2 app
 * is interviewed more deeply, so a turn costs twice as much), is read into the
 * profile, and is written into the draft skill straight away.
 */
import { eq } from 'drizzle-orm';
import type { DB } from '@/db';
import { apps, interviews } from '@/db/schema';
import { askJson, hasAnthropicKey } from '@entoli/analyzer';
import { saveSkill, skillOf } from './apps';
import { charge } from './credits';
import { latestSources } from './integration';
import { latestPlan } from './analysis';
import { answer, applyToSkill, currentQuestion, startState, type Brain, type InterviewState } from './interview';

type AppRow = typeof apps.$inferSelect;

export async function getInterview(db: DB, appId: string): Promise<InterviewState | null> {
  const [r] = await db.select().from(interviews).where(eq(interviews.appId, appId));
  return (r?.state as InterviewState | undefined) ?? null;
}

async function save(db: DB, appId: string, s: InterviewState) {
  await db.insert(interviews).values({ appId, state: s, context: s.context }).onConflictDoUpdate({ target: interviews.appId, set: { state: s, context: s.context, updatedAt: new Date() } });
}

/** Start (or restart) the interview from what the analysis found. Free: no question has been answered yet. */
export async function startInterview(db: DB, app: AppRow, opts: { restart?: boolean } = {}): Promise<{ state: InterviewState; question: string | null }> {
  const existing = await getInterview(db, app.id);
  if (existing && !opts.restart) return { state: existing, question: currentQuestion(existing) };
  const plan = await latestPlan(db, app.id);
  const state = startState(skillOf(app), {
    sources: await latestSources(db, app.id),
    ...(app.origin?.description ? { description: app.origin.description } : {}),
    ...(plan?.profile?.kind ? { kind: plan.profile.kind } : {}),
  });
  await save(db, app.id, state);
  return { state, question: currentQuestion(state) };
}

export const claudeBrain: Brain = async ({ state, topic, answer: said, appName }) => {
  const r = await askJson<{ profile?: Record<string, unknown>; alsoAnswered?: string[]; nextQuestion?: string }>({
    system: `You are Entoli, interviewing the owner of an app called "${appName}" (a ${state.classification.label.toLowerCase()}) so its features can be operated by voice safely. Read their latest answer. Extract only what they actually said into the profile. List any OTHER open topics their answer already covered (by id). Then write the next question: natural, warm, one or two short sentences, specific to their app, building on what they just said. Never invent features. Open topics: ${state.topics.filter((t) => !(t.id in state.answered)).map((t) => `${t.id}: ${t.ask}`).join(' | ')}`,
    prompt: `Question (${topic.id}): ${topic.ask}\nAnswer: ${said}\nProfile so far: ${JSON.stringify(state.profile).slice(0, 4000)}`,
    schema: { type: 'object', additionalProperties: false, properties: {
      profile: { type: 'object', additionalProperties: false, properties: { purpose: { type: 'string' }, audience: { type: 'string' }, topTask: { type: 'string' }, tone: { type: 'string' }, cannot: { type: 'array', items: { type: 'string' } } } },
      alsoAnswered: { type: 'array', items: { type: 'string' } },
      nextQuestion: { type: 'string' },
    }, required: ['alsoAnswered', 'nextQuestion'] },
    effort: 'low', maxTokens: 1200,
  });
  return r.data as Awaited<ReturnType<Brain>>;
};

/** Take an answer: spend the turn, read it, save it, write what was learned into the skill. */
export async function answerInterview(db: DB, app: AppRow, text: string, opts: { via?: 'voice' | 'text'; brain?: Brain | null } = {}): Promise<{ state: InterviewState; question: string | null; error?: string }> {
  const state = await getInterview(db, app.id) ?? (await startInterview(db, app)).state;
  if (!state.current) return { state, question: null };
  const skill = skillOf(app);
  // Deeper layers are interviewed more deeply: a turn costs 1×, 2× or 3× (Layer 1, 2, 3).
  const { levelOf } = await import('./layers');
  const out = await charge(db, app.id, 'interviewTurn', { times: levelOf(skill?.layer ?? app.level).interviewWeight });
  if (out) return { state, question: currentQuestion(state), error: out };
  const brain = opts.brain === undefined ? (hasAnthropicKey() ? claudeBrain : undefined) : opts.brain ?? undefined;
  const next = await answer(state, text.slice(0, 4000), { via: opts.via ?? 'text', ...(brain ? { brain } : {}), appName: app.name });
  await save(db, app.id, next);
  if (skill) await saveSkill(db, app.ownerId, app.id, applyToSkill(skill, next), app.skillStatus === 'published' ? 'published' : 'draft');
  return { state: next, question: currentQuestion(next) };
}

/** The owner corrects the category. Free: nothing is asked of a model. */
export async function setInterviewCategory(db: DB, app: AppRow, id: string): Promise<{ state: InterviewState; question: string | null }> {
  const { CATEGORIES } = await import('./classify');
  const c = CATEGORIES.find((x) => x.id === id);
  if (!c) throw new Error('Unknown category.');
  const { setCategory } = await import('./interview');
  const state = await getInterview(db, app.id) ?? (await startInterview(db, app)).state;
  const next = setCategory(state, c.id);
  await save(db, app.id, next);
  return { state: next, question: currentQuestion(next) };
}
