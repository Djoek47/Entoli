/**
 * The interview: Entoli learns what the app is FOR by asking the person, out loud.
 *
 * Questions come from three places, in this order of importance:
 *   1. what every app needs (what it is for, who uses it, the one thing people do most, what it must never do)
 *   2. the app's category (a store is asked about payments, a game about pausing, a dashboard about filters)
 *   3. the app's own code ("I found a Delete button in src/App.tsx: what does it remove, can it be undone?")
 *
 * Every answer fills the profile; the profile fills the context bar (0-99%: there is always more to learn)
 * and is written into the skill: descriptions, what can be undone, what affects other people, what the app
 * cannot do. Answers can only make the contract STRICTER, never looser.
 *
 * With a model (ANTHROPIC_API_KEY) Claude phrases each question naturally, reads long answers that cover
 * several topics at once, and notices contradictions. Without one, a deterministic interviewer does the same
 * job more plainly. Both produce the same state.
 */
import type { Skill } from '@entoli/sdk/skill';
import { categoryOf, classify, type Classification, type CategoryId } from './classify';

export type TopicKind = 'purpose' | 'audience' | 'top-task' | 'cannot' | 'tone' | 'category' | 'act' | 'screen';
export type Topic = { id: string; kind: TopicKind; weight: number; ask: string; act?: string; screen?: string; why?: string; covers?: string[] };

export type Turn = { topic: string; q: string; a: string | null; via: 'voice' | 'text'; at: string };

export type Profile = {
  purpose?: string;
  audience?: string;
  topTask?: string;
  cannot: string[];
  tone?: string;
  acts: Record<string, { what?: string; undo?: boolean; affectsOthers?: boolean }>;
  screens: Record<string, string>;
  notes: Record<string, string>;
};

export type InterviewState = {
  classification: Classification;
  topics: Topic[];
  /** topic id → the answer (null = skipped). */
  answered: Record<string, string | null>;
  turns: Turn[];
  profile: Profile;
  current: string | null;
  context: number;
  /** The model's own phrasing of the next question, when there is one. */
  phrased?: string;
};

const MAX_ACT_TOPICS = 14;
const MAX_SCREEN_TOPICS = 6;

export function buildTopics(skill: Skill | null, c: Classification, sources: Record<string, { file: string; line: number }[]> = {}): Topic[] {
  const name = skill?.app.name ?? 'your app';
  const topics: Topic[] = [
    { id: 'purpose', kind: 'purpose', weight: 14, ask: `In a sentence or two: what is ${name} for, and what does someone come to it to get done?` },
    { id: 'audience', kind: 'audience', weight: 8, ask: 'Who uses it? Anything about them I should know, like whether they are on the move, at a desk, or new to apps like this?' },
    { id: 'top-task', kind: 'top-task', weight: 9, ask: 'If people could do only one thing by voice, what should it be?' },
  ];
  for (const cq of categoryOf(c.category).questions) topics.push({ id: `cat:${cq.id}`, kind: 'category', weight: cq.weight, ask: cq.ask, why: cq.why, ...(cq.covers ? { covers: cq.covers } : {}) });
  for (const a of (skill?.acts ?? []).filter((x) => !x.name.startsWith('nav.')).slice(0, MAX_ACT_TOPICS)) {
    const where = sources[a.name]?.[0];
    const found = where ? `I found "${a.title ?? a.name}" in ${where.file}` : `There is "${a.title ?? a.name}"`;
    topics.push({ id: `act:${a.name}`, kind: 'act', act: a.name, weight: 5, ask: `${found}. What does it do for the person, and can it be undone afterwards?` });
  }
  const screens = (skill?.map ?? []).filter((n) => n.kind === 'screen');
  if (screens.length > 1) for (const s of screens.slice(0, MAX_SCREEN_TOPICS)) topics.push({ id: `screen:${s.id}`, kind: 'screen', screen: s.id, weight: 2, ask: `What is the "${s.title}" screen for?` });
  if (skill && skill.layer !== 'L1') topics.push({ id: 'roles', kind: 'category', weight: 5, ask: 'Do different people use it differently? For example, does anything a child or a member asks for need a parent\'s or an admin\'s yes? Tell me who, and for what; you can set it per feature on the Map ("Who").' });
  topics.push({ id: 'cannot', kind: 'cannot', weight: 8, ask: `What can ${name} NOT do, that people might still ask for? I will answer those honestly instead of pretending.` });
  topics.push({ id: 'tone', kind: 'tone', weight: 3, ask: 'Last one on style: how should Entoli sound when it speaks for your app: brief and plain, warm, playful, formal?' });
  return topics;
}

export function contextOf(s: Pick<InterviewState, 'topics' | 'answered'>): number {
  const total = s.topics.reduce((n, t) => n + t.weight, 0) || 1;
  // A skipped topic counts for a third: Entoli knows it is unknown, which is something.
  const got = s.topics.reduce((n, t) => (t.id in s.answered ? n + (s.answered[t.id] === null ? t.weight / 3 : t.weight) : n), 0);
  return Math.min(99, Math.round((100 * got) / total));
}

const ORDER: TopicKind[] = ['purpose', 'category', 'top-task', 'audience', 'act', 'cannot', 'screen', 'tone'];
export function nextTopic(s: Pick<InterviewState, 'topics' | 'answered'>): Topic | null {
  for (const kind of ORDER) {
    const t = s.topics.filter((x) => x.kind === kind && !(x.id in s.answered)).sort((a, b) => b.weight - a.weight)[0];
    if (t) return t;
  }
  return null;
}

const ACK = ['Got it.', 'Thanks, that helps.', 'Understood.', 'Clear.', 'Good to know.'];
/** The question, said naturally: a short acknowledgement of the last answer, then the ask. */
export function phrase(t: Topic, s: Pick<InterviewState, 'turns'>): string {
  const last = s.turns.at(-1);
  if (!last) return t.ask;
  if (last.a === null) return `No problem, we can come back to it. ${t.ask}`;
  return `${ACK[s.turns.length % ACK.length]} ${t.ask}`;
}

// ---- reading an answer (deterministic) --------------------------------------------------------------

const SKIP = /^\s*(skip|pass|next|i don'?t know|not sure|no idea|later)\b/i;
const NO_UNDO = /\b(can'?t|cannot|can ?not|no way to|not)\s+(be\s+)?(undo(ne)?|reverse[d]?|restored?|recover(ed)?|get (it )?back)\b|\b(permanent(ly)?|for good|irreversibl[ey]|gone forever|no undo)\b/i;
const UNDO = /\b(can|could)\s+(be\s+)?(undo(ne)?|restored?|recover(ed)?|reversed?)\b|\b(undo|restore|trash|recycle bin|archive|get it back|reversible)\b/i;
const OTHERS = /\b(other (people|users?|person)|another (person|user)|team(mates?)?|everyone|customers?|followers?|notif(y|ies|ication)|send(s)? (an? )?(email|message|invite)|share[sd]? with|guests?|staff)\b/i;

export function readAnswer(t: Topic, answer: string, p: Profile): Profile {
  const a = answer.trim();
  const next: Profile = { ...p, cannot: [...p.cannot], acts: { ...p.acts }, screens: { ...p.screens }, notes: { ...p.notes } };
  switch (t.kind) {
    case 'purpose': next.purpose = a; break;
    case 'audience': next.audience = a; break;
    case 'top-task': next.topTask = a; break;
    case 'tone': next.tone = a; break;
    case 'screen': next.screens[t.screen!] = a; break;
    case 'category': next.notes[t.id] = a; break;
    case 'cannot':
      next.cannot = [...new Set([...p.cannot, ...a.split(/[,;\n]|\band\b|\bor\b/i).map((x) => x.replace(/^\s*(it\s+)?(can'?t|cannot|doesn'?t|does not|no)\s+/i, '').trim()).filter((x) => x.length > 2 && !/^(nothing|none)$/i.test(x))])].slice(0, 12);
      break;
    case 'act': {
      const cur = { ...(p.acts[t.act!] ?? {}) };
      cur.what = a.split(/(?<=[.!?])\s/)[0]!.slice(0, 200);
      if (NO_UNDO.test(a)) cur.undo = false; else if (UNDO.test(a)) cur.undo = true;
      if (OTHERS.test(a)) cur.affectsOthers = true;
      next.acts[t.act!] = cur;
      break;
    }
  }
  return next;
}

// ---- the interviewer (deterministic, or a model) -----------------------------------------------------

export type Brain = (input: { state: InterviewState; topic: Topic; answer: string; appName: string }) => Promise<{ profile?: Partial<Profile>; alsoAnswered?: string[]; nextQuestion?: string }>;

export function startState(skill: Skill | null, opts: { deps?: string[]; description?: string; kind?: string; sources?: Record<string, { file: string; line: number }[]> } = {}): InterviewState {
  const classification = classify({ skill, deps: opts.deps, text: opts.description, kind: opts.kind });
  const topics = buildTopics(skill, classification, opts.sources);
  const s: InterviewState = { classification, topics, answered: {}, turns: [], profile: { cannot: [], acts: {}, screens: {}, notes: {} }, current: null, context: 0 };
  if (opts.description) { s.answered.purpose = opts.description; s.profile.purpose = opts.description; }
  s.current = nextTopic(s)?.id ?? null;
  s.context = contextOf(s);
  return s;
}

export function currentQuestion(s: InterviewState): string | null {
  const t = s.topics.find((x) => x.id === s.current);
  if (!t) return null;
  return s.phrased && s.turns.at(-1)?.topic !== t.id ? s.phrased : phrase(t, s);
}

/** Take an answer to the current question; returns the new state (and the next question in `current`). */
export async function answer(s: InterviewState, text: string, opts: { via?: 'voice' | 'text'; brain?: Brain; appName?: string; now?: Date } = {}): Promise<InterviewState> {
  const t = s.topics.find((x) => x.id === s.current);
  if (!t) return s;
  const skipped = SKIP.test(text) || !text.trim();
  const next: InterviewState = { ...s, phrased: undefined, answered: { ...s.answered, [t.id]: skipped ? null : text.trim() }, turns: [...s.turns, { topic: t.id, q: phrase(t, s), a: skipped ? null : text.trim(), via: opts.via ?? 'text', at: (opts.now ?? new Date()).toISOString() }] };
  next.profile = skipped ? s.profile : readAnswer(t, text, s.profile);
  // A question that also answers a generic one ("what do people do most" ≈ "the one thing by voice").
  if (!skipped) for (const id of t.covers ?? []) if (!(id in next.answered)) { next.answered[id] = text.trim(); if (id === 'top-task') next.profile = { ...next.profile, topTask: text.trim() }; }
  // A long answer often covers more than was asked: a model notices; without one, the purpose answer can reclassify.
  if (!skipped && opts.brain) {
    try {
      const r = await opts.brain({ state: next, topic: t, answer: text, appName: opts.appName ?? 'the app' });
      if (r.profile) next.profile = mergeProfile(next.profile, r.profile);
      for (const id of r.alsoAnswered ?? []) if (next.topics.some((x) => x.id === id) && !(id in next.answered)) next.answered[id] = '(covered in another answer)';
      if (r.nextQuestion) next.phrased = r.nextQuestion;
    } catch { /* the deterministic reading stands */ }
  }
  if (t.kind === 'purpose' && !skipped && next.classification.category === 'general') {
    const c = classify({ text });
    if (c.category !== 'general') {
      next.classification = c;
      for (const cq of categoryOf(c.category).questions) if (!next.topics.some((x) => x.id === `cat:${cq.id}`)) next.topics = [...next.topics, { id: `cat:${cq.id}`, kind: 'category', weight: cq.weight, ask: cq.ask, why: cq.why }];
    }
  }
  const before = next.current;
  next.current = nextTopic(next)?.id ?? null;
  if (next.phrased && next.current === before) delete next.phrased;
  next.context = contextOf(next);
  return next;
}

function mergeProfile(a: Profile, b: Partial<Profile>): Profile {
  return {
    ...a, ...Object.fromEntries(Object.entries(b).filter(([k, v]) => typeof v === 'string' && v && ['purpose', 'audience', 'topTask', 'tone'].includes(k))),
    cannot: [...new Set([...a.cannot, ...(b.cannot ?? [])])].slice(0, 12),
    acts: { ...a.acts, ...Object.fromEntries(Object.entries(b.acts ?? {}).map(([k, v]) => [k, { ...a.acts[k], ...v, ...(a.acts[k]?.undo === false ? { undo: false } : {}) }])) },
    screens: { ...a.screens, ...(b.screens ?? {}) },
    notes: { ...a.notes, ...(b.notes ?? {}) },
  };
}

// ---- into the skill ------------------------------------------------------------------------------------

/**
 * Write what was learned into the skill. Only ever STRICTER: an answer can say something cannot be undone or
 * reaches other people; it can never make an act looser than the code and the analysis found.
 */
export function applyToSkill(skill: Skill, s: InterviewState): Skill {
  const p = s.profile;
  const acts = skill.acts.map((a) => {
    const learned = p.acts[a.name];
    if (!learned) return a;
    const next = { ...a };
    if (learned.what && !a.description) next.description = learned.what;
    if (learned.undo === false) delete next.undo;
    if (learned.affectsOthers && a.radius === 'self') next.radius = 'other-person';
    return next;
  });
  const name = skill.app.name;
  const knowledge = skill.knowledge.filter((k) => !k.topic.startsWith('about:') && !k.topic.startsWith('cannot:'));
  if (p.purpose) knowledge.push({ topic: 'about: what is this app', can: true, answer: p.purpose, phrases: ['what is this', 'what does this app do', 'what can you do'] });
  for (const c of p.cannot) knowledge.push({ topic: `cannot: ${c}`.slice(0, 120), can: false, answer: `No. ${name} can't ${c.replace(/\.$/, '')}.`, phrases: [c.toLowerCase()] });
  return { ...skill, acts, knowledge };
}

export type { CategoryId };

/**
 * The owner says the app is another kind ("it is a game, not a dashboard"). Their word wins: the category's open
 * questions are swapped for the new category's; everything already answered is kept.
 */
export function setCategory(s: InterviewState, id: CategoryId): InterviewState {
  const c = categoryOf(id);
  const keep = s.topics.filter((t) => t.kind !== 'category' || t.id in s.answered);
  const add = c.questions.filter((cq) => !keep.some((t) => t.id === `cat:${cq.id}`)).map((cq): Topic => ({ id: `cat:${cq.id}`, kind: 'category', weight: cq.weight, ask: cq.ask, why: cq.why, ...(cq.covers ? { covers: cq.covers } : {}) }));
  // New category questions go right after the generic opening ones.
  const at = keep.findIndex((t) => t.kind === 'act' || t.kind === 'screen' || t.kind === 'cannot');
  const topics = at < 0 ? [...keep, ...add] : [...keep.slice(0, at), ...add, ...keep.slice(at)];
  const next: InterviewState = { ...s, topics, phrased: undefined, classification: { category: c.id, label: c.label, confidence: 1, runnerUp: s.classification.category === c.id ? s.classification.runnerUp : s.classification.category, evidence: ['chosen by you'] } };
  next.current = nextTopic(next)?.id ?? null;
  next.context = contextOf(next);
  return next;
}
