/**
 * POST /api/intent — the model fallback for phrases the SDK could not resolve
 * on the device, and the meter for voice turns.
 *
 * The model CHOOSES; it never invents. Candidates are the acts that are both
 * in the app's published skill and wired in the calling client. The act name
 * is an enum in the output schema, slot names are an enum, and both are
 * checked again here. The SDK then puts the choice under the commit contract
 * like any other (a model's choice always waits for a yes).
 *
 * Layer 3 (full control): the model may answer with a PLAN, up to MAX_STEPS
 * declared acts in order, each checked exactly like a single choice. The SDK
 * shows the whole plan on one card and waits for a yes before running it.
 */
import { askJson, AiError, hasAnthropicKey, type Usage } from '@entoli/analyzer';
import { actLayer, type Skill, type SkillAct, type SlotType } from '@entoli/sdk/skill';
import type { DB } from '@/db';
import { appByKey, getUsage, meter, skillOf } from './apps';
import { freeAppAllowed } from './billing';
import { PLANS, SOFT_LIMIT_SHARE } from './plans';
import { hit } from './ratelimit';

export type IntentRequest = {
  phrase?: unknown;
  channel?: unknown;
  acts?: unknown;
  /** The act the device matched, if any. */
  hint?: unknown;
  /** The calling app's layer: 'L3' asks for a plan. */
  layer?: unknown;
  /** Layer 3: what was said and asked before (the AI asked a question; this request is the answer). */
  context?: unknown;
  /** A brief: what is happening in the app, so the AI can start the conversation. */
  facts?: unknown;
};

/** "@1" or "@1.slot": the result of an earlier step (resolved and checked on the device when the step runs). */
const REF = /^@\d+(?:\.[A-Za-z][\w-]*)?$/;

/** The most steps one plan may have (the SDK holds the same limit). */
export const MAX_STEPS = 8;

type ClientAct = { name: string; slots: Record<string, { type: SlotType; options?: string[] }> };

export type Step = { act: string; slots: Record<string, string> };
export type Choice = { act: string | null; slots: Record<string, string>; say?: string; steps?: Step[]; ask?: string };
export type Turn = { said: string; asked: string };
export type Chooser = (input: { phrase: string; acts: CandidateAct[]; appName: string; hint?: string; plan?: boolean; context?: Turn[]; facts?: string[] }) => Promise<{ choice: Choice; usage: Usage; costMicros: number }>;
export type CandidateAct = { name: string; title: string; description?: string; phrases: string[]; slots: { name: string; type: SlotType; options?: string[] }[] };

export type IntentResult = { status: number; body: Record<string, unknown>; headers?: Record<string, string> };

export const INTENT_RATE_PER_MIN = Number(process.env.INTENT_RATE_PER_MIN ?? 120);
const MAX_PHRASE = 500;

const SYSTEM = `You route a person's request to one of an app's declared actions. You receive the request and the list of actions the app allows. Pick the single action the request asks for, or "none" if no action fits or the request is not asking for any of them (a question, a remark, a refusal). Fill a slot only with a value the person actually said or clearly meant; for slots with options, use one of the options exactly. Leave out slots you are unsure about: the app will ask. Never pick an action just because it is the closest one.
Also write "say": one or two short, plain sentences spoken back to the person. If you picked an action, say what you are about to do (the app still shows it and asks for a yes when needed; never claim it is done). If not, answer briefly or say what you can do instead, using only the actions listed. The device's own match, if any, is given as a hint; it is usually right.`;

const SYSTEM_PLAN = `You run an app for a person who only speaks to it (full control). You receive their request and the list of actions the app allows. Turn the request into the ordered steps that do it: one step per action, in the order they must happen, at most ${MAX_STEPS}. Use only the listed actions; never invent one, and never add a step the person did not ask for or clearly need. Fill a slot only with a value the person said or clearly meant; for slots with options, use one of the options exactly; leave out what you are unsure about: the app will ask. If nothing fits, return no steps.
A step may use what an earlier step returns: write the slot value as "@N.slot" (the "slot" field of step N's result, N counted from 1), for example a lookup then a booking with "time": "@1.time".
If the request is unclear in a way that changes what you would do, return no steps and put ONE short question in "ask"; otherwise leave "ask" empty.
Also write "say": one or two short, plain sentences spoken back, saying what you are about to do (the app shows the plan and asks for a yes; never claim it is done).`;

const SYSTEM_BRIEF = `You keep an eye on an app for the person using it. You receive what is happening in the app (facts) and the actions it allows. If something deserves their attention, start the conversation: "say" is one or two short, warm, plain sentences naming it and proposing what to do, as a question ("Three chores are overdue. Shall I move them to tomorrow?"). Propose the steps that would do it, using only the listed actions (at most ${MAX_STEPS}); they run only if the person says yes. If nothing needs attention, return no steps and an empty "say".`;

function parseClientActs(raw: unknown): ClientAct[] | null {
  if (!Array.isArray(raw)) return null;
  const out: ClientAct[] = [];
  for (const a of raw.slice(0, 200)) {
    if (!a || typeof a !== 'object' || typeof (a as { name?: unknown }).name !== 'string') continue;
    const slots: ClientAct['slots'] = {};
    const s = (a as { slots?: unknown }).slots;
    if (s && typeof s === 'object') {
      for (const [k, v] of Object.entries(s as Record<string, unknown>)) {
        if (!v || typeof v !== 'object') continue;
        const opts = (v as { options?: unknown }).options;
        slots[k] = { type: (v as { type: SlotType }).type, ...(Array.isArray(opts) ? { options: opts.filter((o): o is string => typeof o === 'string').slice(0, 100) } : {}) };
      }
    }
    out.push({ name: (a as { name: string }).name, slots });
  }
  return out;
}

/** The skill's acts that the client has wired, with runtime options for choice slots the skill leaves open. */
export function candidates(skill: Skill, client: ClientAct[]): CandidateAct[] {
  const wired = new Map(client.map((c) => [c.name, c]));
  return skill.acts.filter((a) => wired.has(a.name) && actLayer(skill, a) === 'L2').map((a: SkillAct) => ({
    name: a.name,
    title: a.title ?? a.name,
    ...(a.description ? { description: a.description } : {}),
    phrases: a.phrases.slice(0, 8),
    slots: Object.entries(a.slots ?? {}).map(([name, s]) => {
      const declared = (s.options ?? []).map((o) => (typeof o === 'string' ? o : o.value));
      const runtime = wired.get(a.name)!.slots[name]?.options ?? [];
      const options = declared.length ? declared : runtime;
      return { name, type: s.type, ...(options.length && (s.type === 'choice' || s.type === 'person') ? { options } : {}) };
    }),
  }));
}

export const claudeChooser: Chooser = async ({ phrase, acts, appName, hint, plan, context, facts }) => {
  const slotNames = [...new Set(acts.flatMap((a) => a.slots.map((s) => s.name)))];
  const slotItems = { type: 'object', additionalProperties: false, required: ['name', 'value'], properties: { name: slotNames.length ? { type: 'string', enum: slotNames } : { type: 'string' }, value: { type: 'string' } } };
  if (plan) {
    const before = context?.length ? `Earlier in this conversation:\n${context.map((t) => `Person: ${JSON.stringify(t.said)}\nYou asked: ${JSON.stringify(t.asked)}`).join('\n')}\n` : '';
    const r = await askJson<{ steps: { act: string; slots: { name: string; value: string }[] }[]; say: string; ask: string }>({
      system: facts?.length ? SYSTEM_BRIEF : SYSTEM_PLAN,
      prompt: facts?.length
        ? `App: ${appName}\nActions:\n${JSON.stringify(acts)}\n\nWhat is happening:\n${facts.map((f) => `- ${f}`).join('\n')}`
        : `App: ${appName}\nActions:\n${JSON.stringify(acts)}\n\n${before}Request: ${JSON.stringify(phrase)}`,
      schema: { type: 'object', additionalProperties: false, required: ['steps', 'say', 'ask'], properties: {
        say: { type: 'string' },
        ask: { type: 'string' },
        steps: { type: 'array', maxItems: MAX_STEPS, items: { type: 'object', additionalProperties: false, required: ['act', 'slots'], properties: { act: { type: 'string', enum: acts.map((a) => a.name) }, slots: { type: 'array', items: slotItems } } } },
      } },
      effort: 'low',
      maxTokens: 3000,
    });
    const steps = r.data.steps.map((st) => ({ act: st.act, slots: Object.fromEntries(st.slots.map((x) => [x.name, x.value])) }));
    return { choice: { act: null, slots: {}, steps, say: r.data.say.slice(0, 400), ...(r.data.ask?.trim() ? { ask: r.data.ask.trim().slice(0, 300) } : {}) }, usage: r.usage, costMicros: r.costMicros };
  }
  const schema = {
    type: 'object', additionalProperties: false, required: ['act', 'slots', 'say'],
    properties: {
      say: { type: 'string' },
      act: { type: 'string', enum: [...acts.map((a) => a.name), 'none'] },
      slots: {
        type: 'array',
        items: { type: 'object', additionalProperties: false, required: ['name', 'value'], properties: { name: slotNames.length ? { type: 'string', enum: slotNames } : { type: 'string' }, value: { type: 'string' } } },
      },
    },
  };
  const r = await askJson<{ act: string; slots: { name: string; value: string }[]; say: string }>({
    system: SYSTEM,
    prompt: `App: ${appName}\nActions:\n${JSON.stringify(acts)}\n${hint ? `Device match (hint): ${hint}\n` : ''}\nRequest: ${JSON.stringify(phrase)}`,
    schema,
    effort: 'low',
    maxTokens: 2048,
  });
  const slots: Record<string, string> = {};
  for (const s of r.data.slots) slots[s.name] = s.value;
  return { choice: { act: r.data.act === 'none' ? null : r.data.act, slots, say: r.data.say.slice(0, 400) }, usage: r.usage, costMicros: r.costMicros };
};

/** A plan: every step admitted like a single choice; steps the app does not allow are dropped. */
export function admitPlan(choice: Choice, acts: CandidateAct[]): Choice {
  const say = typeof choice.say === 'string' && choice.say.trim() ? { say: choice.say.trim().slice(0, 400) } : {};
  const steps: Step[] = [];
  for (const st of (choice.steps ?? []).slice(0, MAX_STEPS)) {
    const one = admit({ act: st.act, slots: st.slots ?? {} }, acts);
    if (!one.act) continue;
    // A reference to an earlier step passes as it is: the device resolves and checks it when the step runs.
    const def = acts.find((a) => a.name === one.act)!;
    for (const [k, v] of Object.entries(st.slots ?? {})) if (typeof v === 'string' && REF.test(v.trim()) && def.slots.some((x) => x.name === k)) one.slots[k] = v.trim();
    steps.push({ act: one.act, slots: one.slots });
  }
  const ask = !steps.length && typeof choice.ask === 'string' && choice.ask.trim() ? { ask: choice.ask.trim().slice(0, 300) } : {};
  const refs = steps.some((st) => Object.values(st.slots).some((v) => REF.test(v)));
  return { act: steps.length === 1 && !refs ? steps[0]!.act : null, slots: steps.length === 1 && !refs ? steps[0]!.slots : {}, ...(steps.length > 1 || refs ? { steps } : {}), ...say, ...ask };
}

/** Keep only what the chosen act declares; option slots must use an option. */
export function admit(choice: Choice, acts: CandidateAct[]): Choice {
  const say = typeof choice.say === 'string' && choice.say.trim() ? { say: choice.say.trim().slice(0, 400) } : {};
  const act = acts.find((a) => a.name === choice.act);
  if (!act) return { act: null, slots: {}, ...say };
  const slots: Record<string, string> = {};
  for (const s of act.slots) {
    const v = choice.slots[s.name];
    if (typeof v !== 'string' || !v.trim()) continue;
    if (s.options?.length && !s.options.includes(v)) {
      const ci = s.options.find((o) => o.toLowerCase() === v.trim().toLowerCase());
      if (ci) slots[s.name] = ci;
      continue;
    }
    slots[s.name] = v.trim().slice(0, 500);
  }
  return { act: act.name, slots, ...say };
}

function originAllowed(allowed: string[], origin: string | null): boolean {
  if (!allowed.length) return true;
  if (!origin) return false;
  return allowed.some((a) => a === origin || (a.startsWith('*.') && new URL(origin).hostname.endsWith(a.slice(1))));
}

export async function handleIntent(db: DB, input: { key: string | null; origin: string | null; body: IntentRequest }, deps: { choose?: Chooser; modelAvailable?: boolean } = {}): Promise<IntentResult> {
  const app = input.key ? await appByKey(db, input.key) : null;
  if (!app) return { status: 401, body: { error: 'invalid or revoked app key' } };
  let allowed = true;
  try { allowed = originAllowed(app.allowedOrigins, input.origin); } catch { allowed = false; }
  if (!allowed) return { status: 403, body: { error: 'origin not allowed for this key' } };

  const rl = await hit(db, `intent:${app.id}`, INTENT_RATE_PER_MIN);
  if (!rl.ok) return { status: 429, body: { error: 'rate limit' }, headers: { 'retry-after': String(Math.ceil((rl.resetAt.getTime() - Date.now()) / 1000)) } };

  const { phrase, channel } = input.body;
  if (typeof phrase !== 'string' || !phrase.trim() || phrase.length > MAX_PHRASE) return { status: 400, body: { error: `phrase must be 1-${MAX_PHRASE} characters` } };
  if (channel !== 'text' && channel !== 'voice') return { status: 400, body: { error: 'channel must be "text" or "voice"' } };

  const plan = PLANS[app.plan];
  // Layer 1 has no Entoli AI: the device answers, or the developer's own resolver.
  if (!plan.ai) return { status: 402, body: { error: 'Entoli AI (Layers 2 and 3) comes with the subscription. On Layer 1 phrases resolve on the device, or connect your own AI with the resolver option.', plan: plan.id } };
  if (!(await freeAppAllowed(db, app))) return { status: 402, body: { error: 'The Developer plan covers one app. Upgrade this app in the dashboard.', plan: plan.id } };
  const usage = await getUsage(db, app.id);
  if (plan.hardLimit && usage.textIntents >= plan.includedText) {
    return { status: 402, body: { error: `Monthly limit of ${plan.includedText.toLocaleString()} intents reached on the ${plan.name} plan. On-device matching keeps working.`, plan: plan.id } };
  }
  const usageHeaders = (u: { textIntents: number; voiceTurns: number }) => {
    const h: Record<string, string> = { 'x-entoli-text-intents': `${u.textIntents}/${plan.includedText}`, 'x-entoli-voice-turns': String(u.voiceTurns) };
    if (u.textIntents >= plan.includedText * SOFT_LIMIT_SHARE) h['x-entoli-warning'] = u.textIntents >= plan.includedText ? 'over included intents (billed as overage)' : 'over 80% of included intents';
    return h;
  };

  const skill = skillOf(app);
  if (!skill || app.skillStatus !== 'published') return { status: 409, body: { error: 'Publish this app\'s skill in the dashboard first.' } };
  const client = parseClientActs(input.body.acts);
  if (!client) return { status: 400, body: { error: 'acts must be an array' } };
  const acts = candidates(skill, client);

  const modelAvailable = deps.modelAvailable ?? hasAnthropicKey();
  if (!acts.length || !modelAvailable) {
    return { status: 200, body: { act: null, slots: {}, reason: !acts.length ? 'no wired acts' : 'model unavailable' } };
  }

  const choose = deps.choose ?? claudeChooser;
  let choice: Choice = { act: null, slots: {} };
  let spent: { usage: Usage; costMicros: number } = { usage: { tokensIn: 0, tokensOut: 0, cacheRead: 0, cacheWrite: 0 }, costMicros: 0 };
  try {
    const hint = typeof input.body.hint === 'string' && acts.some((a) => a.name === input.body.hint) ? input.body.hint : undefined;
    // Layer 3 asks for a plan, when the app itself is published on Layer 3.
    const plan = input.body.layer === 'L3' && skill.layer === 'L3';
    const context = plan && Array.isArray(input.body.context)
      ? (input.body.context as unknown[]).slice(-4).filter((t): t is Turn => !!t && typeof (t as Turn).said === 'string' && typeof (t as Turn).asked === 'string').map((t) => ({ said: t.said.slice(0, 500), asked: t.asked.slice(0, 300) }))
      : [];
    const facts = plan && Array.isArray(input.body.facts) ? (input.body.facts as unknown[]).filter((f): f is string => typeof f === 'string' && !!f.trim()).slice(0, 20).map((f) => f.slice(0, 300)) : [];
    const r = await choose({ phrase: phrase.trim(), acts, appName: skill.app.name, ...(hint ? { hint } : {}), ...(plan ? { plan } : {}), ...(context.length ? { context } : {}), ...(facts.length ? { facts } : {}) });
    choice = plan && (r.choice.steps || r.choice.ask) ? admitPlan(r.choice, acts) : admit(r.choice, acts);
    spent = r;
  } catch (e) {
    if (e instanceof AiError) {
      if (e.usage) spent = { usage: e.usage, costMicros: 0 };
      if (e.reason !== 'refusal' && e.reason !== 'invalid_json' && e.reason !== 'truncated') return { status: 503, body: { error: 'model unavailable, try again' } };
    } else {
      console.error('[intent] model call failed', e);
      return { status: 503, body: { error: 'model unavailable, try again' } };
    }
  }
  const u = await meter(db, app.id, {
    ...(channel === 'voice' ? { voice: 1 } : { text: 1 }),
    modelCalls: 1, tokensIn: spent.usage.tokensIn, tokensOut: spent.usage.tokensOut, costMicros: spent.costMicros,
  });
  return { status: 200, body: { act: choice.act, slots: choice.slots, ...(choice.steps ? { steps: choice.steps } : {}), ...(choice.ask ? { ask: choice.ask } : {}), ...(choice.say ? { say: choice.say } : {}) }, headers: usageHeaders(u) };
}
