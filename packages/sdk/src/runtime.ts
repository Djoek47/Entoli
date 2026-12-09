/**
 * The Entoli runtime: phrase in, one card out, commit under the contract.
 *
 *   1. a question about the app        → answered from skill.knowledge only
 *   2. on device (tacit's tier-0 matcher, no network) → act + slots
 *   3. unresolved and a key is set     → /api/intent, which may only CHOOSE
 *                                        among declared acts; never invent one
 *   4. the contract decides: hold 1.6 s, a yes, or "Do exactly this"
 *
 * Layer 3 (full control): one sentence may become a PLAN, several declared acts in order. The plan is one card
 * under the strictest contract of its steps (a plan the AI made always waits for a yes), then the steps run one
 * after another, each on its own screen when the app gives `navigate`. It stops at the first failure and says
 * what was done; one Undo takes back every step that ran, last first. The AI still only CHOOSES declared acts.
 *
 * One card at a time. Every state has a way out.
 */

import { HOLD_MS, fingerprint, planCommit, type Channel, type CommitPlan } from './contract.js';
import type { ActDef, Candidate, Ctx, Option, SlotDef } from './engine/core-types.js';
import { remainder } from './engine/free.js';
import { resolveQuantity, resolveWhen } from './engine/grammar.js';
import { LocalResolver } from './engine/local.js';
import { pickAct } from './engine/route.js';
import { matchPhrase, tokenize } from './engine/text.js';
import { answerFrom, isKnowledgeQuestion, NO_KNOWLEDGE } from './knowledge.js';
import { actLayer, optionValue, type ActLayer, type ChoiceOption, type Layer, type Mode, type Radius, type Skill, type SkillAct, type SkillSlot, type SlotType } from './skill.js';

export type RuntimeSlot = Omit<SkillSlot, 'options'> & { options?: ChoiceOption[] | (() => ChoiceOption[]) };
export type SlotsSpec = Record<string, RuntimeSlot | SlotType>;

export type ActHandler = (slots: Record<string, unknown>, info: { channel: Channel; act: string }) => unknown;

export type ActOptions = {
  /** Takes the act back. Without it the act can never run on silence. */
  undo?: (result: unknown, slots: Record<string, unknown>) => unknown;
  voiceOnly?: boolean;
  exact?: boolean;
  radius?: Radius;
  kind?: 'feature' | 'setting';
  /**
   * The act only reads or explains: it changes nothing. It runs at once, with no hold and no
   * yes, because there is nothing to veto or undo. It never lowers anything else: settings,
   * other-person, external, exact and voiceOnly acts keep their yes.
   */
  readOnly?: boolean;
  title?: string;
  /** Extra trigger phrases, added to the skill's. */
  phrases?: string[];
  /** One line for the receipt. Defaults to the title and arguments. */
  describe?: (slots: Record<string, unknown>) => string;
  /**
   * What Entoli says when the act has finished (shown on the card and spoken in a
   * live conversation), instead of "Done: <receipt>". For acts whose result is
   * something to hear: a proposal, an explanation, a next step.
   */
  say?: (result: unknown, slots: Record<string, unknown>) => string | undefined;
  /**
   * Normalise and check the slots BEFORE the card is drawn, so the card shows
   * exactly what will run. Return new slots, or a string to refuse (shown to
   * the person; nothing runs).
   */
  prepare?: (slots: Record<string, unknown>) => Record<string, unknown> | string;
};

export type Arg = { name: string; label: string; value: unknown; display: string };

export type Receipt = {
  id: string;
  act: string;
  title: string;
  summary: string;
  at: number;
  undoable: boolean;
  undone?: boolean;
};

export type Phase =
  | 'idle' | 'thinking' | 'ask' | 'narrow' | 'hold' | 'confirm' | 'exact'
  | 'blocked' | 'answer' | 'none' | 'running' | 'done' | 'error'
  /** Sent to someone whose yes it needs (roles); it runs when they say yes. */
  | 'waiting';

/** One step of a Layer 3 plan, as the card shows it. */
export type PlanStep = { act: string; title: string; args: Arg[]; summary: string; status: 'waiting' | 'running' | 'done' | 'failed' | 'skipped' };

export type StageState = {
  phase: Phase;
  said?: string;
  channel?: Channel;
  act?: string;
  title?: string;
  args?: Arg[];
  why?: string;
  holdMs?: number;
  holdEndsAt?: number;
  fingerprint?: string;
  message?: string;
  can?: boolean | null;
  ask?: { slot: string; prompt: string; options?: string[] };
  choices?: { act: string; title: string }[];
  /** Where the act was understood: on device or by the model. */
  via?: 'device' | 'model';
  /** Layer 2: what the AI said back (shown above the card, spoken in voice mode). */
  reply?: string;
  /** Layer 3: the steps of the plan on the card, with where each one is. */
  plan?: PlanStep[];
  /** Roles: whose yes this needs ("a parent"); the yes on this card sends the request to them. */
  approval?: string;
  /** Roles, on the approver's device: requests waiting for this person's yes. */
  requests?: ApprovalRequest[];
  receipts: Receipt[];
};

/** A request that needs someone else's yes (roles). Plain data: the app delivers it to them, and their device calls approve(). */
export type ApprovalRequest = { id: string; by: string | null; approvers: string[]; said: string; summary: string; steps: { act: string; values: Record<string, unknown> }[] };

export type RemoteRequest = {
  phrase: string;
  channel: Channel;
  layer: Layer;
  /** The act the device matched, if any: the AI can confirm it cheaply. */
  hint?: string;
  /** Layer 3: what was said and asked before in this conversation (the AI asked a question; this is the answer). */
  context?: { said: string; asked: string }[];
  /** A brief: what is happening in the app, so the AI can start the conversation. */
  facts?: string[];
  acts: { name: string; title: string; phrases: string[]; slots: Record<string, { type: SlotType; options?: string[] }> }[];
};
/**
 * What the AI (or a developer's own resolver) answers: an act from the skill or none, and, on Layer 2, what to say.
 * On Layer 3 it may answer `steps` instead: several declared acts, in order (a plan). Each is checked like a single choice.
 */
export type RemoteChoice = { act: string | null; slots?: Record<string, unknown>; say?: string; steps?: { act: string; slots?: Record<string, unknown> }[]; ask?: string } | null;
export type RemoteResolver = (req: RemoteRequest) => Promise<RemoteChoice>;

export type Timers = {
  now(): number;
  set(fn: () => void, ms: number): unknown;
  clear(id: unknown): void;
};

const realTimers: Timers = {
  now: () => Date.now(),
  set: (fn, ms) => setTimeout(fn, ms),
  clear: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
};

export type EntoliOptions = {
  skill: Skill;
  /** Public app key (ek_live_… / ek_test_…). Enables the model fallback. */
  key?: string;
  /** Where /api/intent lives. Defaults to https://entoli.dev */
  endpoint?: string;
  mode?: Mode;
  /** Override the skill's layer. */
  layer?: Layer;
  /**
   * Your own AI ("bring your own"): asked on Layer 1 for phrases the device did
   * not understand, and on Layer 2 in place of Entoli's AI. It may only choose
   * among declared acts, like Entoli's.
   */
  resolver?: RemoteResolver;
  timers?: Timers;
  fetch?: typeof fetch;
  /**
   * 'contract' (default): self + undo runs after the 1.6 s hold.
   * 'always': every act waits for an explicit yes. Can only make things stricter.
   */
  confirm?: 'contract' | 'always';
  /**
   * Layer 3: take the person to a screen of the map before a step runs there (the act's `screen`).
   * Without it, steps run where the person is.
   */
  navigate?: (screen: { id: string; title: string; path?: string }) => unknown;
  /** Roles: who is using the app ("parent", "child"). Left out, role rules do not apply. */
  role?: string;
  /** Roles: deliver a request to the people whose yes it needs. Their device calls approve(request). */
  requestApproval?: (request: ApprovalRequest) => unknown;
};

/** The most steps one plan may have. */
export const MAX_PLAN_STEPS = 8;

type Registered = {
  name: string;
  title: string;
  phrases: string[];
  slots: Record<string, RuntimeSlot>;
  radius: Radius;
  undoFn?: ActOptions['undo'];
  voiceOnly: boolean;
  exact: boolean;
  kind: 'feature' | 'setting';
  readOnly: boolean;
  declared: boolean;
  /** Effective layer: 'L2' the AI may pick it, 'L1' device only. ('off' acts are never registered.) */
  layer: Exclude<ActLayer, 'off'>;
  handler: ActHandler;
  describe?: ActOptions['describe'];
  say?: ActOptions['say'];
  prepare?: ActOptions['prepare'];
};

type Step = { reg: Registered; values: Record<string, unknown>; labels: Record<string, string> };

/** A value an earlier step will provide ("find a free slot, then book it"): step index, and which field of its result. */
type Ref = { $step: number; key?: string };
const isRef = (v: unknown): v is Ref => !!v && typeof v === 'object' && typeof (v as Ref).$step === 'number';
const hasRef = (values: Record<string, unknown>) => Object.values(values).some(isRef);
/** "@1" or "@1.slot" in a plan from the AI: the result of step 1 (or one field of it). */
const REF = /^@(\d+)(?:\.([A-Za-z][\w-]*))?$/;
/** "undo that", "undo all of that", "take it back": undoes the last thing done (a whole plan included). */
const UNDO_LAST = /^(?:undo(?: that| it| this| all(?: of)?(?: that| it| this)?| everything| the last (?:one|thing))?|take (?:that|it|all of that|everything) back)(?: please)?$/;

type Pending = {
  reg: Registered;
  values: Record<string, unknown>;
  labels: Record<string, string>;
  via: 'device' | 'model';
  said: string;
  channel: Channel;
  reply?: string;
  /** Layer 3: the steps of a plan (then reg/values are unused), and which step a question is for. */
  plan?: Step[];
  askStep?: number;
  /** Roles: whose yes it needs; the yes on the card sends it to them. */
  approvers?: string[];
};

/** "Book Maya Friday and remind me at 2:30, then save the route" → its clauses. */
const CLAUSE = /\s*(?:;|,\s*and then\b|,\s*then\b|\band then\b|\bthen\b|,\s*and\b|\band also\b|\band\b|,)\s*/i;

const RANK: Record<Radius, number> = { self: 0, 'other-person': 1, external: 2 };
const YES = /^(yes|yeah|yep|sure|ok|okay|do it|confirm|go ahead|go|yes please|do exactly this)$/;
const NO = /^(no|nope|cancel|stop|not that|never mind|nevermind|don t)$/;

let seq = 0;
const uid = () => `r${Date.now().toString(36)}${(seq++).toString(36)}`;

function slotSpec(s: RuntimeSlot | SlotType): RuntimeSlot {
  return typeof s === 'string' ? { type: s } : s;
}

function optionsOf(s: RuntimeSlot): Option[] {
  const raw = typeof s.options === 'function' ? s.options() : s.options ?? [];
  return raw.map((o) => {
    const v = optionValue(o);
    return { value: v.value, label: v.label, aliases: v.aliases };
  });
}

function display(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object' && 'label' in (v as object)) return String((v as { label: unknown }).label);
  return String(v);
}

function humanize(name: string): string {
  const s = name.replace(/[._-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export class Entoli {
  readonly skill: Skill;
  readonly mode: Mode;
  /** L1: the device answers (menu responds). L2: Entoli's AI answers, then the change goes on the card. */
  readonly layer: Layer;
  private readonly confirmMode: 'contract' | 'always';
  private readonly key?: string;
  private readonly remote?: RemoteResolver;
  /** A developer's own resolver on a Layer 1 app: asked only when the device did not understand. */
  private readonly byo: boolean;
  private readonly timers: Timers;
  private readonly navigate?: EntoliOptions['navigate'];
  private readonly role?: string;
  private readonly requestApproval?: EntoliOptions['requestApproval'];
  private approvalsUrl?: { f?: typeof fetch; base: string; key: string };
  /** Layer 3: the AI asked a question; the next sentence answers it, with this context. */
  private convo: { said: string; asked: string }[] | null = null;
  private readonly acts = new Map<string, Registered>();
  private readonly listeners = new Set<(s: StageState) => void>();
  private readonly undoers = new Map<string, () => unknown>();
  private readonly local = new LocalResolver();
  private pending: Pending | null = null;
  private holdTimer: unknown = null;
  private narrowText = '';
  private _state: StageState = { phase: 'idle', receipts: [] };
  /** Counts for the developer: how much resolved on device. */
  readonly stats = { device: 0, model: 0, knowledge: 0, unresolved: 0 };

  constructor(opts: EntoliOptions) {
    this.skill = opts.skill;
    this.mode = opts.mode ?? opts.skill.mode;
    this.confirmMode = opts.confirm ?? 'contract';
    if (opts.key !== undefined) this.key = opts.key;
    this.timers = opts.timers ?? realTimers;
    if (opts.navigate) this.navigate = opts.navigate;
    if (opts.role) this.role = opts.role;
    if (opts.requestApproval) this.requestApproval = opts.requestApproval;
    // With an app key, Entoli keeps waiting requests: the owner decides in the dashboard, syncApprovals() picks them up.
    else if (opts.key) {
      const f = opts.fetch ?? globalThis.fetch?.bind(globalThis);
      const base = (opts.endpoint ?? 'https://entoli.dev').replace(/\/$/, '');
      const key = opts.key;
      this.requestApproval = (r) => f?.(`${base}/api/approvals`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` }, body: JSON.stringify(r) });
      this.approvalsUrl = { f, base, key };
    }
    this.layer = opts.layer ?? opts.skill.layer;
    // Layer 1: no Entoli AI. Only a resolver the developer brings is ever asked.
    // Layer 2: Entoli's AI (with the app key), or the developer's own resolver.
    if (opts.resolver) this.remote = opts.resolver;
    else if (opts.key && (this.layer !== 'L1' || opts.skill.acts.some((a) => a.layer === 'L2'))) this.remote = httpResolver(opts.endpoint ?? 'https://entoli.dev', opts.key, opts.fetch);
    this.byo = !!opts.resolver && this.layer === 'L1' && !opts.skill.acts.some((a) => a.layer === 'L2');
  }

  get state(): StageState {
    return this._state;
  }

  get hasKey(): boolean {
    return !!this.key;
  }

  subscribe(fn: (s: StageState) => void): () => void {
    this.listeners.add(fn);
    fn(this._state);
    return () => this.listeners.delete(fn);
  }

  private set(next: Omit<StageState, 'receipts'> & { receipts?: Receipt[] }): void {
    this._state = { ...next, receipts: next.receipts ?? this._state.receipts };
    for (const l of this.listeners) l(this._state);
  }

  /**
   * Wire an act to the app's real function. The skill's declaration and the
   * code's options are merged STRICTER-WINS: the larger radius, voiceOnly or
   * exact if either says so, and undo only when an undo function exists.
   */
  register(name: string, slots: SlotsSpec, handler: ActHandler, opts: ActOptions = {}): () => void {
    const declared = this.skill.acts.find((a) => a.name === name);
    const layer = actLayer({ layer: this.layer }, declared ?? {});
    if (layer === 'off') {
      // Declared but not connected: the developer chose to keep it manual.
      return () => {};
    }
    const skillSlots = declared?.slots ?? {};
    const merged: Record<string, RuntimeSlot> = {};
    for (const [k, v] of Object.entries(skillSlots)) merged[k] = { ...v };
    for (const [k, v] of Object.entries(slots)) merged[k] = { ...(merged[k] ?? {}), ...slotSpec(v) };

    const radius = [declared?.radius, opts.radius].filter((r): r is Radius => !!r)
      .reduce<Radius>((a, b) => (RANK[b] > RANK[a] ? b : a), 'self');
    if (!declared && !opts.radius) {
      // Undeclared and no radius from code either: assume the worst.
      console.warn(`[entoli] act "${name}" is not in the skill and has no radius; treating it as external`);
    }
    const reg: Registered = {
      name,
      title: opts.title ?? declared?.title ?? humanize(name),
      phrases: [...(declared?.phrases ?? []), ...(opts.phrases ?? [])],
      slots: merged,
      radius: !declared && !opts.radius ? 'external' : radius,
      voiceOnly: !!(declared?.voiceOnly || opts.voiceOnly),
      exact: !!(declared?.exact || opts.exact),
      kind: declared?.kind === 'setting' || opts.kind === 'setting' ? 'setting' : 'feature',
      readOnly: !!opts.readOnly,
      declared: !!declared,
      layer,
      handler,
    };
    if (opts.undo && declared?.undo !== false) reg.undoFn = opts.undo;
    if (opts.describe) reg.describe = opts.describe;
    if (opts.prepare) reg.prepare = opts.prepare;
    if (opts.say) reg.say = opts.say;
    if (reg.phrases.length === 0) reg.phrases.push(humanize(name).toLowerCase());
    this.acts.set(name, reg);
    return () => {
      if (this.acts.get(name) === reg) this.acts.delete(name);
    };
  }

  registered(): string[] {
    return [...this.acts.keys()];
  }

  /** Acts declared in the skill that no code has wired. */
  unwired(): SkillAct[] {
    return this.skill.acts.filter((a) => !this.acts.has(a.name));
  }

  private ctx(): Ctx {
    return {
      now: new Date(this.timers.now()),
      actor: { id: 'me' },
      attention: { foreground: true, unlocked: true, proximityClear: true, listening: true },
    };
  }

  private toActDef(r: Registered): ActDef {
    const slots: Record<string, SlotDef> = {};
    let order = 0;
    for (const [name, s] of Object.entries(r.slots)) {
      const base = { order: order++, required: !!s.required };
      if (s.type === 'choice' || s.type === 'person') {
        slots[name] = { ...base, primitive: 'chip', options: () => optionsOf(s) };
      } else if (s.type === 'quantity') {
        slots[name] = { ...base, primitive: 'quantity', resolve: (t) => resolveQuantity(t) };
      } else if (s.type === 'when') {
        slots[name] = { ...base, primitive: 'when', resolve: (t, c) => resolveWhen(t, c) };
      } else {
        const rest = remainder(r.phrases);
        // ghostField: the matcher leaves free text out of routing evidence.
        slots[name] = { ...base, primitive: 'ghostField', resolve: (t) => rest(t) };
      }
    }
    return { name: r.name, phrases: r.phrases, slots, radius: r.radius, commit: () => ({ id: r.name }) };
  }

  private optionsFor = (act: ActDef, slot: string): Option[] => {
    const r = this.acts.get(act.name);
    const s = r?.slots[slot];
    return s && (s.type === 'choice' || s.type === 'person') ? optionsOf(s) : [];
  };

  /** Say or type something, as the person. */
  async hear(text: string, opts: { channel?: Channel } = {}): Promise<StageState> {
    const said = text.trim();
    const channel: Channel = opts.channel ?? 'text';
    if (!said) return this._state;
    const low = said.toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();

    // One request waiting for this person: "yes" or "no" decides it.
    const waiting = this._state.requests;
    if (waiting && waiting.length === 1 && /^(yes|yeah|yep|approve|ok|okay|sure)( please| do it)?$|^(no|nope|decline|not now)$/.test(low)) {
      await this.decideApproval(waiting[0]!.id, !/^(no|nope|decline|not now)$/.test(low));
      return this._state;
    }

    // "Undo all of that": the last thing done, taken back (unless the app has its own act for these words).
    if (UNDO_LAST.test(low) && ![...this.acts.values()].some((r) => r.phrases.some((x) => x.toLowerCase() === low))) {
      const last = this._state.receipts.find((r) => r.undoable && !r.undone);
      if (!last) { this.set({ phase: 'answer', said, channel, message: 'There is nothing to undo.', can: null }); return this._state; }
      await this.undo(last.id);
      return this._state;
    }

    // A yes or a no answers the card on the stage, if one is waiting.
    const ph = this._state.phase;
    if (ph === 'hold' || ph === 'confirm' || ph === 'exact') {
      if (YES.test(low)) { await this.confirm(this._state.fingerprint); return this._state; }
      if (NO.test(low)) { this.notThat(); return this._state; }
    }
    if (NO.test(low) && ph !== 'idle') { this.notThat(); return this._state; }

    // The card asked for a missing slot: this is the answer.
    if (ph === 'ask' && this.pending && this._state.ask) {
      const slot = this._state.ask.slot;
      // Layer 3: the question is for one step of the plan.
      const target: { reg: Registered; values: Record<string, unknown>; labels: Record<string, string> } =
        this.pending.plan && this.pending.askStep !== undefined ? this.pending.plan[this.pending.askStep]! : this.pending;
      const reg = target.reg;
      const def = this.toActDef(reg).slots[slot]!;
      const spec = reg.slots[slot]!;
      let cands: Candidate[];
      if (spec.type === 'freeText') cands = [{ value: said, label: said, score: 1 }];
      else if (def.resolve) cands = def.resolve(said, this.ctx(), {});
      else cands = matchOptions(said, optionsOf(spec));
      const top = cands[0];
      if (top && top.score >= 0.6) {
        target.values[slot] = top.value;
        target.labels[slot] = top.label ?? display(top.value);
        return this.pending.plan ? this.advancePlan() : this.advance();
      }
      // Not an answer to the question: treat it as a new request.
    }

    this.clearHold();
    this.pending = null;

    if (isKnowledgeQuestion(said)) {
      const a = answerFrom(this.skill.knowledge, said);
      this.stats.knowledge++;
      this.set({ phase: 'answer', said, channel, message: a ? a.entry.answer : NO_KNOWLEDGE, can: a ? a.entry.can : null });
      return this._state;
    }
    // "What is…", "which…", "why…": answered when the app's knowledge covers it; otherwise it may still be a
    // request phrased as a question ("what did I miss?"), so it goes on to the features.
    if (/^\s*(what|which|why|who|where)\b/i.test(said) && /\?\s*$|^\s*(what|which|why|who|where)\b.*\b(is|are|does|do|difference|mean)\b/i.test(said)) {
      const a = answerFrom(this.skill.knowledge, said, 0.7);
      if (a) {
        this.stats.knowledge++;
        this.set({ phase: 'answer', said, channel, message: a.entry.answer, can: a.entry.can });
        return this._state;
      }
    }

    const defs = [...this.acts.values()].map((r) => this.toActDef(r));
    const ctx = this.ctx();
    // Layer 3: several things in one sentence become a plan. On the device only when every clause is understood.
    const localPlan = this.layer === 'L3' ? this.planLocally(said, defs, ctx) : null;
    if (localPlan && !this.remote) return this.beginPlan(localPlan, said, channel, 'device');
    const scores = this.local.scoreSync(said, defs, ctx, this.optionsFor);
    let decision = pickAct(scores);
    if (decision.kind === 'none') {
      // The act was named but a required slot was not given ("change the theme").
      // tacit's router scores that below the start threshold; Entoli opens the
      // act anyway so the card can ASK, which is still not consent to anything.
      const named = scores.filter((s) => s.score > 0 && s.phraseMatch >= 0.9);
      if (named.length === 1) decision = { kind: 'start', act: named[0]!.act, scores };
    }

    // An act chosen only by a word in its options (no phrase of its own), where the app says it cannot do what was
    // asked ("export my notes to pdf"): say so instead of acting.
    if (decision.kind === 'start') {
      const top = scores.find((x) => x.act === decision.act);
      if (top && top.phraseMatch < 0.9) {
        const a = answerFrom(this.skill.knowledge, said);
        // Only when the app says it CANNOT do this: running a different act would contradict its own answer.
        if (a && a.entry.can === false) {
          this.stats.knowledge++;
          this.set({ phase: 'answer', said, channel, message: a.entry.answer, can: a.entry.can });
          return this._state;
        }
      }
    }

    // Layer 2: the AI answers every new request, then the change goes on the card.
    const deviceOnly = decision.kind === 'start' && this.acts.get(decision.act)?.layer === 'L1';
    const anyAi = [...this.acts.values()].some((r) => r.layer === 'L2' && r.declared);
    if (anyAi && this.remote && !this.byo && !deviceOnly) {
      const hint = decision.kind === 'start' ? decision.act : null;
      this.set({ phase: 'thinking', said, channel });
      let choice: RemoteChoice = null;
      try {
        choice = await this.remote(this.remoteRequest(said, channel, hint, 'L2'));
      } catch (e) {
        // The AI is unreachable or over its limit: the device still understands what it can.
        if (localPlan) return this.beginPlan(localPlan, said, channel, 'device');
        if (decision.kind === 'none') {
          this.set({ phase: 'error', said, channel, message: `Could not reach Entoli: ${(e as Error).message}` });
          return this._state;
        }
        choice = null;
      }
      if (choice) {
        const reply = typeof choice.say === 'string' && choice.say.trim() ? choice.say.trim().slice(0, 400) : undefined;
        // Layer 3: the AI answered with a plan. Every step must be a declared, wired act the AI may pick.
        if (this.layer === 'L3') {
          const steps = this.admitSteps(choice.steps);
          if (steps.length > 1 || (steps.length === 1 && hasRef(steps[0]!.values))) { this.convo = null; return this.beginPlan(steps, said, channel, 'model', reply); }
          if (steps.length === 1) { this.convo = null; return this.begin(steps[0]!.reg, { values: steps[0]!.values, labels: steps[0]!.labels }, said, channel, 'model', reply); }
          // Unclear: the AI asks one question, and the answer carries on this conversation.
          const asked = typeof choice.ask === 'string' ? choice.ask.trim().slice(0, 300) : '';
          if (asked) {
            this.convo = [...(this.convo ?? []), { said, asked }].slice(-4);
            this.set({ phase: 'ask', said, channel, act: 'plan', title: 'One question', reply: asked, via: 'model', ask: { slot: '', prompt: asked } });
            return this._state;
          }
        }
        const reg = choice.act ? this.acts.get(choice.act) : undefined;
        // The model may only choose among declared, wired, Layer 2 acts. Anything else is no act.
        if (reg && reg.declared && reg.layer === 'L2') {
          const admitted = this.admit(reg, choice.slots ?? {});
          // When the device understood the same act, the AI only confirmed it: not a model guess.
          const agrees = decision.kind === 'start' && decision.act === reg.name;
          const fill = agrees ? this.fillLocal(said, defs.find((d) => d.name === reg.name)!, ctx) : { values: {}, labels: {} };
          return this.begin(reg, { values: { ...fill.values, ...admitted.values }, labels: { ...fill.labels, ...admitted.labels } }, said, channel, agrees ? 'device' : 'model', reply);
        }
        // A reply that came with a refused pick would describe something that will not happen.
        if (reply && !choice.act) {
          this.stats.model++;
          this.set({ phase: 'answer', said, channel, message: reply, can: null, via: 'model', reply });
          return this._state;
        }
      }
    }

    if (localPlan) return this.beginPlan(localPlan, said, channel, 'device');
    if (decision.kind === 'start') {
      const def = defs.find((d) => d.name === decision.act)!;
      return this.begin(this.acts.get(decision.act)!, this.fillLocal(said, def, ctx), said, channel, 'device');
    }
    if (decision.kind === 'narrow') {
      this.narrowText = said;
      this.stats.device++;
      this.set({
        phase: 'narrow', said, channel, message: 'Which one?',
        choices: decision.acts.map((a) => ({ act: a, title: this.acts.get(a)!.title })),
      });
      return this._state;
    }

    // Layer 1 has no Entoli AI; a developer's own resolver ("bring your own AI") may still be asked.
    if (this.byo && this.remote) {
      this.set({ phase: 'thinking', said, channel });
      let choice: RemoteChoice = null;
      try {
        choice = await this.remote(this.remoteRequest(said, channel, null, 'all'));
      } catch (e) {
        this.set({ phase: 'error', said, channel, message: `Could not reach the resolver: ${(e as Error).message}` });
        return this._state;
      }
      const reg = choice?.act ? this.acts.get(choice.act) : undefined;
      if (choice && reg && reg.declared) {
        const { values, labels } = this.admit(reg, choice.slots ?? {});
        return this.begin(reg, { values, labels }, said, channel, 'model');
      }
    }

    this.stats.unresolved++;
    this.set({
      phase: 'none', said, channel,
      message: isQuestionish(said) ? NO_KNOWLEDGE : "I can't do that here. Try one of these:",
      choices: [...this.acts.values()].slice(0, 4).map((r) => ({ act: r.name, title: r.title })),
    });
    return this._state;
  }

  /** Pick one act from a NARROW (or a suggestion). Picking is not consent: the card still asks. */
  async choose(act: string): Promise<StageState> {
    const reg = this.acts.get(act);
    if (!reg) return this._state;
    const said = this._state.phase === 'narrow' ? this.narrowText : '';
    const channel = this._state.channel ?? 'text';
    const fill = said ? this.fillLocal(said, this.toActDef(reg), this.ctx()) : { values: {}, labels: {} };
    return this.begin(reg, fill, said || reg.title, channel, 'device');
  }

  private fillLocal(said: string, def: ActDef, ctx: Ctx): { values: Record<string, unknown>; labels: Record<string, string> } {
    const cands = this.local.fillSync(said, def, {}, ctx, this.optionsFor);
    const values: Record<string, unknown> = {};
    const labels: Record<string, string> = {};
    for (const [slot, list] of Object.entries(cands)) {
      const top = list[0];
      if (!top) continue;
      values[slot] = top.value;
      labels[slot] = top.label ?? display(top.value);
    }
    return { values, labels };
  }

  /** Check a model's slot values against the declared types. Unknown or off-list values are dropped. */
  private admit(reg: Registered, raw: Record<string, unknown>) {
    const values: Record<string, unknown> = {};
    const labels: Record<string, string> = {};
    for (const [name, v] of Object.entries(raw)) {
      const s = reg.slots[name];
      if (!s || v === null || v === undefined) continue;
      if (s.type === 'choice' || s.type === 'person') {
        const opts = optionsOf(s);
        const hit = opts.find((o) => o.value === v || o.label.toLowerCase() === String(v).toLowerCase());
        if (hit) { values[name] = hit.value; labels[name] = hit.label; }
        else if (s.type === 'person' && opts.length === 0 && typeof v === 'string') { values[name] = v; labels[name] = v; }
      } else if (s.type === 'quantity') {
        const n = typeof v === 'number' ? v : Number(v);
        if (Number.isFinite(n)) { values[name] = { n, label: String(n) }; labels[name] = String(n); }
      } else if (s.type === 'when') {
        const c = resolveWhen(String(v), this.ctx())[0];
        if (c) { values[name] = c.value; labels[name] = c.label ?? String(v); }
      } else if (typeof v === 'string' && v.trim()) {
        values[name] = v.trim(); labels[name] = v.trim();
      }
    }
    return { values, labels };
  }

  private remoteRequest(phrase: string, channel: Channel, hint: string | null, which: 'L2' | 'all'): RemoteRequest {
    return {
      phrase,
      channel,
      layer: this.layer,
      ...(hint ? { hint } : {}),
      ...(this.convo ? { context: this.convo } : {}),
      acts: [...this.acts.values()].filter((r) => r.declared && (which === 'all' || r.layer === 'L2')).map((r) => ({
        name: r.name,
        title: r.title,
        phrases: r.phrases,
        slots: Object.fromEntries(Object.entries(r.slots).map(([k, s]) => {
          const o = s.type === 'choice' || s.type === 'person' ? optionsOf(s).map((x) => String(x.value)) : undefined;
          return [k, o ? { type: s.type, options: o } : { type: s.type }];
        })),
      })),
    };
  }

  private begin(reg: Registered, fill: { values: Record<string, unknown>; labels: Record<string, string> }, said: string, channel: Channel, via: 'device' | 'model', reply?: string): StageState {
    this.stats[via]++;
    this.pending = { reg, values: { ...fill.values }, labels: { ...fill.labels }, via, said, channel, ...(reply ? { reply } : {}) };
    return this.advance();
  }

  private args(p: Pending): Arg[] {
    return Object.entries(p.reg.slots)
      .filter(([n]) => n in p.values)
      .map(([n, s]) => ({ name: n, label: s.label ?? humanize(n), value: p.values[n], display: p.labels[n] ?? display(p.values[n]) }));
  }

  /** Ask for what is missing, or put the act under the contract. */
  private advance(): StageState {
    const p = this.pending!;
    const { reg, said, channel } = p;
    const base = { said, channel, act: reg.name, title: reg.title, args: this.args(p), via: p.via, ...(p.reply ? { reply: p.reply } : {}) };

    for (const [name, s] of Object.entries(reg.slots)) {
      if (s.required && !(name in p.values)) {
        const opts = s.type === 'choice' || s.type === 'person' ? optionsOf(s).map((o) => o.label) : undefined;
        this.set({ ...base, phase: 'ask', ask: { slot: name, prompt: s.prompt ?? `${s.label ?? humanize(name)}?`, ...(opts ? { options: opts } : {}) } });
        return this._state;
      }
    }

    if (reg.prepare) {
      let out: Record<string, unknown> | string;
      try { out = reg.prepare({ ...p.values }); } catch (e) { out = (e as Error).message; }
      if (typeof out === 'string') {
        this.pending = null;
        this.set({ ...base, phase: 'error', message: out });
        return this._state;
      }
      for (const [k, v] of Object.entries(out)) {
        if (p.values[k] !== v) { p.values[k] = v; p.labels[k] = display(v); }
      }
      base.args = this.args(p);
    }

    // Roles: who may ask, and whose yes it needs.
    const gate = this.roleGate([reg]);
    if (gate.refused) {
      this.pending = null;
      this.set({ ...base, phase: 'blocked', message: gate.refused, why: gate.refused });
      return this._state;
    }
    if (gate.approvers) {
      p.approvers = gate.approvers;
      this.set({ ...base, phase: 'confirm', approval: gate.approvers.join(' or '), why: `${reg.title} needs a yes from ${gate.approvers.join(' or ')}.` });
      return this._state;
    }

    let plan: CommitPlan = planCommit(
      { radius: reg.radius, undo: !!reg.undoFn, voiceOnly: reg.voiceOnly, exact: reg.exact, kind: reg.kind, fromModel: p.via === 'model' },
      channel,
    );
    // A read-only act has nothing to veto: it runs at once. Only the plain "hold" case is relaxed.
    const holdOnly = reg.readOnly && !reg.undoFn && plan.assent === 'yes' && reg.radius === 'self' && !reg.exact && !reg.voiceOnly && reg.kind !== 'setting' && p.via !== 'model';
    if (holdOnly || (reg.readOnly && plan.assent === 'hold')) {
      this.set({ ...base, phase: 'running' });
      void this.commit();
      return this._state;
    }
    if (plan.assent === 'hold' && this.confirmMode === 'always') plan = { assent: 'yes', why: 'This app asks before every action.' };
    if (plan.assent === 'blocked') {
      this.pending = null;
      this.set({ ...base, phase: 'blocked', message: plan.why, why: plan.why });
    } else if (plan.assent === 'exact') {
      this.set({ ...base, phase: 'exact', why: plan.why, fingerprint: fingerprint(reg.name, p.values) });
    } else if (plan.assent === 'yes') {
      this.set({ ...base, phase: 'confirm', why: plan.why });
    } else {
      const now = this.timers.now();
      this.set({ ...base, phase: 'hold', why: plan.why, holdMs: plan.holdMs, holdEndsAt: now + plan.holdMs });
      this.holdTimer = this.timers.set(() => { this.holdTimer = null; void this.commit(); }, plan.holdMs);
    }
    return this._state;
  }

  private clearHold(): void {
    if (this.holdTimer !== null) { this.timers.clear(this.holdTimer); this.holdTimer = null; }
  }

  /**
   * The explicit yes. On an exact card the yes must carry the fingerprint of
   * what was shown, and it must still match what would run.
   */
  async confirm(shown?: string): Promise<StageState> {
    const ph = this._state.phase;
    if (!this.pending || !(ph === 'hold' || ph === 'confirm' || ph === 'exact')) return this._state;
    if (ph === 'exact') {
      const now = this.pending.plan ? this.planFingerprint(this.pending.plan) : fingerprint(this.pending.reg.name, this.pending.values);
      if (!shown || shown !== this._state.fingerprint || shown !== now) {
        this.clearHold();
        this.pending = null;
        this.set({ ...this._state, phase: 'error', message: 'What was shown is not what would run. Nothing happened. Ask again.' });
        return this._state;
      }
    }
    this.clearHold();
    if (this.pending.approvers) return this.sendForApproval(this.pending);
    return this.commit();
  }

  /** The way out. Always available; nothing runs. */
  notThat(): void {
    this.clearHold();
    const was = this._state;
    this.pending = null;
    this.convo = null;
    this.set({ phase: 'idle', said: was.said, message: was.act ? `Not done: ${was.title}.` : undefined });
  }

  private async commit(): Promise<StageState> {
    const p = this.pending;
    if (!p) return this._state;
    if (p.plan) return this.commitPlan(p);
    this.pending = null;
    const { reg } = p;
    this.set({ ...this._state, phase: 'running' });
    try {
      const result = await reg.handler({ ...p.values }, { channel: p.channel, act: reg.name });
      const args = this.args(p);
      const summary = reg.describe?.(p.values) ?? [reg.title, ...args.map((a) => a.display)].filter(Boolean).join(' · ');
      const receipt: Receipt = { id: uid(), act: reg.name, title: reg.title, summary, at: this.timers.now(), undoable: !!reg.undoFn };
      if (reg.undoFn) {
        const fn = reg.undoFn;
        const values = { ...p.values };
        this.undoers.set(receipt.id, () => fn(result, values));
      }
      const said = (() => { try { return reg.say?.(result, p.values)?.trim(); } catch { return undefined; } })();
      this.set({ phase: 'done', said: p.said, act: reg.name, title: reg.title, args, message: said || `Done: ${summary}`, receipts: [receipt, ...this._state.receipts].slice(0, 20) });
    } catch (e) {
      this.set({ phase: 'error', said: p.said, act: reg.name, title: reg.title, message: `That failed: ${(e as Error).message}` });
    }
    return this._state;
  }

  // ---- Layer 3: plans ---------------------------------------------------------------------------------------

  /** Split the sentence into clauses; a plan only when there are several and the device understands every one. */
  private planLocally(said: string, defs: ActDef[], ctx: Ctx): Step[] | null {
    const parts = said.split(CLAUSE).map((x) => x.trim()).filter((x) => x.length > 1);
    if (parts.length < 2 || parts.length > MAX_PLAN_STEPS) return null;
    const steps: Step[] = [];
    for (const part of parts) {
      const scores = this.local.scoreSync(part, defs, ctx, this.optionsFor);
      let d = pickAct(scores);
      if (d.kind === 'none') {
        const named = scores.filter((x) => x.score > 0 && x.phraseMatch >= 0.9);
        if (named.length === 1) d = { kind: 'start', act: named[0]!.act, scores };
      }
      if (d.kind !== 'start') return null;
      const reg = this.acts.get(d.act)!;
      steps.push({ reg, ...this.fillLocal(part, defs.find((x) => x.name === d.act)!, ctx) });
    }
    return steps;
  }

  private beginPlan(steps: Step[], said: string, channel: Channel, via: 'device' | 'model', reply?: string): StageState {
    this.stats[via]++;
    this.pending = { reg: steps[0]!.reg, values: {}, labels: {}, via, said, channel, ...(reply ? { reply } : {}), plan: steps.map((x) => ({ reg: x.reg, values: { ...x.values }, labels: { ...x.labels } })) };
    return this.advancePlan();
  }

  private stepArgs(st: Step): Arg[] {
    return Object.entries(st.reg.slots).filter(([n]) => n in st.values)
      .map(([n, sl]) => ({ name: n, label: sl.label ?? humanize(n), value: st.values[n], display: st.labels[n] ?? display(st.values[n]) }));
  }

  private stepSummary(st: Step): string {
    return st.reg.describe?.(st.values) ?? [st.reg.title, ...this.stepArgs(st).map((a) => a.display)].filter(Boolean).join(' · ');
  }

  private planView(steps: Step[], status: PlanStep['status'] = 'waiting'): PlanStep[] {
    return steps.map((st) => ({ act: st.reg.name, title: st.reg.title, args: this.stepArgs(st), summary: this.stepSummary(st), status }));
  }

  private planFingerprint(steps: Step[]): string {
    return fingerprint('plan', { steps: steps.map((st) => ({ act: st.reg.name, args: st.values })) });
  }

  /** Ask for what any step is missing, then put the whole plan under the strictest contract of its steps. */
  private advancePlan(): StageState {
    const p = this.pending!;
    const steps = p.plan!;
    const base = { said: p.said, channel: p.channel, act: 'plan', title: steps.length === 1 ? steps[0]!.reg.title : `${steps.length} steps`, via: p.via, ...(p.reply ? { reply: p.reply } : {}) };

    for (let i = 0; i < steps.length; i++) {
      const st = steps[i]!;
      for (const [name, sl] of Object.entries(st.reg.slots)) {
        // "Find a free slot, then book it": a detail the step before (a lookup) will provide. Never into a step
        // that needs a yes to exactly what is shown: those ask, so the card shows the real value.
        const prev = steps[i - 1];
        if (sl.required && !(name in st.values) && prev && prev.reg.readOnly && st.reg.radius !== 'external' && !st.reg.exact) {
          st.values[name] = { $step: i - 1, key: name } satisfies Ref;
          st.labels[name] = `from step ${i}`;
          continue;
        }
        if (sl.required && !(name in st.values)) {
          p.askStep = i;
          const opts = sl.type === 'choice' || sl.type === 'person' ? optionsOf(sl).map((o) => o.label) : undefined;
          this.set({ ...base, phase: 'ask', plan: this.planView(steps), ask: { slot: name, prompt: `Step ${i + 1}, ${st.reg.title}: ${sl.prompt ?? `${sl.label ?? humanize(name)}?`}`, ...(opts ? { options: opts } : {}) } });
          return this._state;
        }
      }
    }
    delete p.askStep;

    for (const st of steps) {
      if (!st.reg.prepare || hasRef(st.values)) continue; // a step with values from earlier steps is prepared when it runs
      let out: Record<string, unknown> | string;
      try { out = st.reg.prepare({ ...st.values }); } catch (e) { out = (e as Error).message; }
      if (typeof out === 'string') {
        this.pending = null;
        this.set({ ...base, phase: 'error', plan: this.planView(steps), message: `${st.reg.title}: ${out}` });
        return this._state;
      }
      for (const [k, v] of Object.entries(out)) if (st.values[k] !== v) { st.values[k] = v; st.labels[k] = display(v); }
    }

    // The strictest step decides: blocked > exact > yes > hold. A plan the AI made is never silent.
    const RANK_ASSENT = { hold: 0, yes: 1, exact: 2, blocked: 3 } as const;
    let worst: CommitPlan = { assent: 'hold', holdMs: HOLD_MS, why: 'Every step is yours only, and can be undone.' };
    for (const st of steps) {
      const r = st.reg;
      let c = planCommit({ radius: r.radius, undo: !!r.undoFn, voiceOnly: r.voiceOnly, exact: r.exact, kind: r.kind, fromModel: p.via === 'model' }, p.channel);
      if (r.readOnly && c.assent === 'yes' && !r.undoFn && r.radius === 'self' && !r.exact && !r.voiceOnly && r.kind !== 'setting' && p.via !== 'model') c = { assent: 'hold', holdMs: HOLD_MS, why: c.why };
      if (RANK_ASSENT[c.assent] > RANK_ASSENT[worst.assent]) worst = { ...c, why: `${r.title}: ${c.why}` } as CommitPlan;
    }
    if (worst.assent === 'hold' && this.confirmMode === 'always') worst = { assent: 'yes', why: 'This app asks before every action.' };
    const view = this.planView(steps);
    const gate = this.roleGate(steps.map((x) => x.reg));
    if (gate.refused) {
      this.pending = null;
      this.set({ ...base, phase: 'blocked', plan: view, message: gate.refused, why: gate.refused });
      return this._state;
    }
    if (gate.approvers) {
      p.approvers = gate.approvers;
      this.set({ ...base, phase: 'confirm', plan: view, approval: gate.approvers.join(' or '), why: `This needs a yes from ${gate.approvers.join(' or ')}.` });
      return this._state;
    }
    if (worst.assent === 'blocked') {
      this.pending = null;
      this.set({ ...base, phase: 'blocked', plan: view, message: worst.why, why: worst.why });
    } else if (worst.assent === 'exact') {
      this.set({ ...base, phase: 'exact', plan: view, why: worst.why, fingerprint: this.planFingerprint(steps) });
    } else if (worst.assent === 'yes') {
      this.set({ ...base, phase: 'confirm', plan: view, why: worst.why });
    } else {
      const now = this.timers.now();
      this.set({ ...base, phase: 'hold', plan: view, why: worst.why, holdMs: worst.holdMs, holdEndsAt: now + worst.holdMs });
      this.holdTimer = this.timers.set(() => { this.holdTimer = null; void this.commit(); }, worst.holdMs);
    }
    return this._state;
  }

  /** Run the steps in order, each on its own screen; stop at the first failure. One receipt undoes every step that ran. */
  private async commitPlan(p: Pending): Promise<StageState> {
    this.pending = null;
    const steps = p.plan!;
    const view = this.planView(steps);
    const ran: { summary: string; undo?: () => unknown; readOnly?: boolean }[] = [];
    const results: unknown[] = [];
    let failed: { at: number; message: string } | null = null;
    for (let i = 0; i < steps.length; i++) {
      const st = steps[i]!;
      view[i] = { ...view[i]!, status: 'running' };
      this.set({ phase: 'running', said: p.said, channel: p.channel, act: 'plan', title: `${steps.length} steps`, plan: [...view], via: p.via, ...(p.reply ? { reply: p.reply } : {}) });
      try {
        const screenId = this.skill.acts.find((a) => a.name === st.reg.name)?.screen;
        const node = screenId ? this.skill.map.find((n) => n.id === screenId) : undefined;
        if (this.navigate && node) await this.navigate({ id: node.id, title: node.title, ...(node.path ? { path: node.path } : {}) });
        this.resolveRefs(st, i, results);
        const result = await st.reg.handler({ ...st.values }, { channel: p.channel, act: st.reg.name });
        results[i] = result;
        const values = { ...st.values };
        const fn = st.reg.undoFn;
        ran.push({ summary: this.stepSummary(st), ...(fn ? { undo: () => fn(result, values) } : {}), ...(st.reg.readOnly ? { readOnly: true } : {}) });
        view[i] = { ...view[i]!, status: 'done', summary: this.stepSummary(st), args: this.stepArgs(st) };
      } catch (e) {
        view[i] = { ...view[i]!, status: 'failed' };
        for (let j = i + 1; j < steps.length; j++) view[j] = { ...view[j]!, status: 'skipped' };
        failed = { at: i, message: (e as Error).message };
        break;
      }
    }
    let receipts = this._state.receipts;
    if (ran.length) {
      // A step that only read (a lookup) changed nothing: it never stands in the way of undoing the rest.
      const undoable = ran.some((r) => r.undo) && ran.every((r) => r.undo || r.readOnly);
      const receipt: Receipt = { id: uid(), act: 'plan', title: `${ran.length} steps`, summary: ran.map((r) => r.summary).join(' · '), at: this.timers.now(), undoable };
      if (undoable) this.undoers.set(receipt.id, async () => { for (const r of [...ran].reverse()) await r.undo?.(); });
      receipts = [receipt, ...receipts].slice(0, 20);
    }
    const base = { said: p.said, channel: p.channel, act: 'plan', title: `${steps.length} steps`, plan: view, receipts };
    if (failed) {
      const st = steps[failed.at]!;
      this.set({ ...base, phase: 'error', message: `Stopped at step ${failed.at + 1}, ${st.reg.title}: ${failed.message}.${ran.length ? ` Done before it: ${ran.map((r) => r.summary).join('; ')}.` : ' Nothing ran.'}` });
    } else {
      this.set({ ...base, phase: 'done', message: `Done: ${ran.map((r) => r.summary).join('; ')}.` });
    }
    return this._state;
  }

  /** The AI's plan, step by step: declared acts it may pick; "@1.slot" values become references to earlier steps. */
  private admitSteps(raw: unknown): Step[] {
    const steps: Step[] = [];
    if (!Array.isArray(raw)) return steps;
    for (const st of raw.slice(0, MAX_PLAN_STEPS) as { act?: unknown; slots?: Record<string, unknown> }[]) {
      const r = st && typeof st.act === 'string' ? this.acts.get(st.act) : undefined;
      if (!r || !r.declared || r.layer !== 'L2') continue;
      const plain: Record<string, unknown> = {};
      const refs: Record<string, Ref> = {};
      for (const [k, v] of Object.entries(st.slots ?? {})) {
        const m = typeof v === 'string' ? REF.exec(v.trim()) : null;
        const n = m ? Number(m[1]) - 1 : -1;
        // Only to an EARLIER step that is in the plan, and never into a step that needs a yes to exactly what is shown.
        if (m && n >= 0 && n < steps.length && r.slots[k] && r.radius !== 'external' && !r.exact) refs[k] = { $step: n, ...(m[2] ? { key: m[2] } : { key: k }) };
        else if (!m) plain[k] = v;
      }
      const admitted = this.admit(r, plain);
      for (const [k, ref] of Object.entries(refs)) { admitted.values[k] = ref; admitted.labels[k] = `from step ${ref.$step + 1}`; }
      steps.push({ reg: r, ...admitted });
    }
    return steps;
  }

  /** Fill a step's references from what earlier steps returned, checked like any value; then prepare it. */
  private resolveRefs(st: Step, i: number, results: unknown[]): void {
    if (!hasRef(st.values)) return;
    for (const [k, v] of Object.entries(st.values)) {
      if (!isRef(v)) continue;
      const src = results[v.$step];
      const got = src && typeof src === 'object' && v.key && v.key in (src as object) ? (src as Record<string, unknown>)[v.key] : src;
      if (got === undefined || got === null || got === '') throw new Error(`step ${v.$step + 1} found nothing to use for ${st.reg.slots[k]?.label ?? humanize(k)}`);
      if (typeof got === 'object') { st.values[k] = got; st.labels[k] = display(got); continue; }
      const a = this.admit(st.reg, { [k]: got });
      if (!(k in a.values)) throw new Error(`"${String(got)}" from step ${v.$step + 1} is not a valid ${st.reg.slots[k]?.label ?? humanize(k)}`);
      st.values[k] = a.values[k]; st.labels[k] = a.labels[k] ?? display(a.values[k]);
    }
    if (st.reg.prepare) {
      const out = st.reg.prepare({ ...st.values });
      if (typeof out === 'string') throw new Error(out);
      for (const [k, v] of Object.entries(out)) if (st.values[k] !== v) { st.values[k] = v; st.labels[k] = display(v); }
    }
    void i;
  }

  /** Roles: may this person ask for these acts, and whose yes do they need? */
  private roleGate(regs: Registered[]): { refused?: string; approvers?: string[] } {
    if (!this.role) return {};
    const approvers = new Set<string>();
    for (const r of regs) {
      const roles = this.skill.acts.find((a) => a.name === r.name)?.roles;
      if (!roles) continue;
      if (roles.ask && !roles.ask.includes(this.role)) return { refused: `Only ${roles.ask.join(' or ')} can ${r.title.charAt(0).toLowerCase()}${r.title.slice(1)}.` };
      if (roles.approve && !roles.approve.includes(this.role)) for (const a of roles.approve) approvers.add(a);
    }
    return approvers.size ? { approvers: [...approvers] } : {};
  }

  /** The yes on a card that needs someone else's yes: send the request to them. Nothing runs here. */
  private sendForApproval(p: Pending): StageState {
    this.pending = null;
    const steps = p.plan ?? [{ reg: p.reg, values: p.values, labels: p.labels }];
    const who = p.approvers!.join(' or ');
    if (!this.requestApproval) {
      this.set({ ...this._state, phase: 'blocked', message: `This needs a yes from ${who}, and this app has no way to ask for it yet.` });
      return this._state;
    }
    const request: ApprovalRequest = {
      id: uid(), by: this.role ?? null, approvers: p.approvers!, said: p.said,
      summary: steps.map((st) => this.stepSummary(st)).join(' · '),
      steps: steps.map((st) => ({ act: st.reg.name, values: { ...st.values } })),
    };
    try { void this.requestApproval(request); } catch { /* the app reports its own delivery errors */ }
    this.set({ ...this._state, phase: 'waiting', message: `Sent to ${who}. It runs when they say yes.` });
    return this._state;
  }

  /**
   * On the approver's device: their yes to a request someone else made. It runs at once (this call is the yes),
   * after checking every step against this app's own declared acts and this person's role.
   */
  /**
   * Pick up requests decided in the Entoli dashboard: approved ones run here (each step checked against this app's
   * declared acts again); declined ones are said. Call it when the app opens, or every minute.
   */
  async syncApprovals(): Promise<number> {
    const a = this.approvalsUrl;
    if (!a?.f) return 0;
    const res = await a.f(`${a.base}/api/approvals`, { headers: { authorization: `Bearer ${a.key}` } }).catch(() => null);
    if (!res || !res.ok) return 0;
    const body = (await res.json().catch(() => ({}))) as { decided?: (ApprovalRequest & { approved: boolean })[] };
    let n = 0;
    for (const d of body.decided ?? []) {
      if (d.approved) { await this.approve(d, { decidedElsewhere: true }); n++; }
      else this.set({ ...this._state, phase: 'answer', said: d.said, message: `Not approved: ${d.summary}.`, can: null });
    }
    return n;
  }

  /**
   * On the approver's device (a parent's phone): the requests waiting for this person's role, shown as a list with
   * yes and no. The app vouches for the role: set role only for a person it has signed in as that role.
   */
  async pendingApprovals(): Promise<ApprovalRequest[]> {
    const a = this.approvalsUrl;
    if (!a?.f || !this.role) return [];
    const res = await a.f(`${a.base}/api/approvals?pending=${encodeURIComponent(this.role)}`, { headers: { authorization: `Bearer ${a.key}` } }).catch(() => null);
    if (!res || !res.ok) return [];
    const body = (await res.json().catch(() => ({}))) as { pending?: ApprovalRequest[] };
    const list = (body.pending ?? []).slice(0, 20);
    if (list.length && (this._state.phase === 'idle' || this._state.requests)) {
      this.set({ ...this._state, phase: 'answer', said: '', message: list.length === 1 ? `${list[0]!.by ?? 'Someone'} asks: ${list[0]!.summary}.` : `${list.length} requests wait for your yes.`, requests: list, can: null });
    } else if (!list.length && this._state.requests) this.set({ phase: 'idle', receipts: this._state.receipts });
    return list;
  }

  /** The approver's yes or no, recorded with Entoli; a yes runs here at once (each step checked again). */
  async decideApproval(id: string, yes: boolean): Promise<boolean> {
    const a = this.approvalsUrl;
    if (!a?.f || !this.role) return false;
    const res = await a.f(`${a.base}/api/approvals/decide`, { method: 'POST', headers: { authorization: `Bearer ${a.key}`, 'content-type': 'application/json' }, body: JSON.stringify({ id, approve: yes, role: this.role }) }).catch(() => null);
    const rest = (this._state.requests ?? []).filter((r) => r.id !== id);
    if (!res || !res.ok) { this.set({ ...this._state, phase: 'error', message: 'That could not be decided. Try again.' }); return false; }
    this.set({ ...this._state, requests: rest.length ? rest : undefined, phase: 'answer', message: yes ? 'Approved.' : 'Declined.', can: null });
    if (yes) await this.syncApprovals();
    return true;
  }

  /** Pick up the latest brief Entoli wrote for this app (from facts the app sent, or on its schedule). */
  async pickUpBrief(storage?: Pick<Storage, 'getItem' | 'setItem'>): Promise<boolean> {
    const a = this.approvalsUrl;
    if (!a?.f) return false;
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    const slot = `entoli:brief-seen:${this.skill.app.name}`;
    let since = 0;
    try { since = Number(store?.getItem(slot) ?? 0) || 0; } catch { /* private mode */ }
    const res = await a.f(`${a.base}/api/briefs?since=${since}`, { headers: { authorization: `Bearer ${a.key}` } }).catch(() => null);
    if (!res || !res.ok) return false;
    const body = (await res.json().catch(() => ({}))) as { brief?: { say: string; steps?: { act: string; slots?: Record<string, unknown> }[]; at: number } | null };
    if (!body.brief || this._state.phase !== 'idle') return false;
    try { store?.setItem(slot, String(body.brief.at)); } catch { /* private mode */ }
    this.brief(body.brief);
    return true;
  }

  async approve(request: ApprovalRequest, opts: { decidedElsewhere?: boolean } = {}): Promise<StageState> {
    const steps: Step[] = [];
    for (const st of request.steps ?? []) {
      const reg = this.acts.get(st.act);
      if (!reg || !reg.declared) { this.set({ ...this._state, phase: 'error', message: `This app has no "${st.act}".` }); return this._state; }
      const roles = this.skill.acts.find((a) => a.name === reg.name)?.roles;
      if (!opts.decidedElsewhere && roles?.approve && (!this.role || !roles.approve.includes(this.role))) { this.set({ ...this._state, phase: 'error', message: `Only ${roles.approve.join(' or ')} can say yes to ${reg.title}.` }); return this._state; }
      const plain = Object.fromEntries(Object.entries(st.values ?? {}).filter(([, v]) => !isRef(v)));
      const refs = Object.entries(st.values ?? {}).filter(([, v]) => isRef(v));
      const a = this.admit(reg, plain);
      for (const [k, v] of refs) { a.values[k] = v; a.labels[k] = `from step ${(v as Ref).$step + 1}`; }
      steps.push({ reg, ...a });
    }
    if (!steps.length) return this._state;
    return this.commitPlan({ reg: steps[0]!.reg, values: {}, labels: {}, via: 'device', said: request.said, channel: 'text', plan: steps });
  }

  /**
   * The AI (or the app) starts the conversation: "Three chores are overdue. Shall I move them to tomorrow?"
   * A brief is a plan that waits for a yes, like any plan the AI made; Max speaks it.
   */
  brief(input: { say: string; steps?: { act: string; slots?: Record<string, unknown> }[] }): StageState {
    this.clearHold();
    this.pending = null;
    const channel: Channel = this.mode === 'text' ? 'text' : 'voice';
    const say = String(input.say ?? '').trim().slice(0, 400);
    const steps = this.admitSteps(input.steps);
    if (!steps.length) { this.set({ phase: 'answer', said: '', channel, message: say, can: null, via: 'model', reply: say }); return this._state; }
    return this.beginPlan(steps, '', channel, 'model', say);
  }

  /**
   * Briefs on a schedule: when the app opens, and every hour while it stays open, a brief is written from the app's
   * facts if the last one is older than `hours` (remembered on this device). Returns a function that stops it.
   */
  briefEvery(o: { hours?: number; facts: () => string[] | Promise<string[]>; storage?: Pick<Storage, 'getItem' | 'setItem'> }): () => void {
    const every = Math.max(1, o.hours ?? 24) * 3_600_000;
    const store = o.storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    const slot = `entoli:brief:${this.skill.app.name}`;
    let stopped = false;
    const check = async () => {
      if (stopped) return;
      let last: number | null = null;
      try { const v = store?.getItem(slot); last = v === null || v === undefined ? null : Number(v); } catch { /* private mode */ }
      const now = this.timers.now();
      if ((last !== null && now - last < every) || this._state.phase !== 'idle') return;
      try { store?.setItem(slot, String(now)); } catch { /* private mode */ }
      await this.briefFrom(await o.facts());
    };
    void check();
    let id: unknown = null;
    const loop = () => { id = this.timers.set(() => { void check(); loop(); }, 3_600_000); };
    loop();
    return () => { stopped = true; if (id !== null) this.timers.clear(id); };
  }

  /** Ask the AI for a brief from what is happening in the app (the app's own facts). */
  async briefFrom(facts: string[]): Promise<StageState> {
    if (!this.remote || !facts.length) return this._state;
    const req = { ...this.remoteRequest('(brief)', this.mode === 'text' ? 'text' : 'voice', null, 'L2'), facts: facts.slice(0, 20).map((f) => String(f).slice(0, 300)) };
    const r = await this.remote(req).catch(() => null);
    if (!r || !r.say) return this._state;
    return this.brief({ say: r.say, ...(r.steps ? { steps: r.steps } : r.act ? { steps: [{ act: r.act, ...(r.slots ? { slots: r.slots } : {}) }] } : {}) });
  }

  async undo(receiptId: string): Promise<boolean> {
    const fn = this.undoers.get(receiptId);
    const r = this._state.receipts.find((x) => x.id === receiptId);
    if (!fn || !r || r.undone) return false;
    await fn();
    this.undoers.delete(receiptId);
    this.set({ ...this._state, phase: 'done', message: `Undone: ${r.summary}`, receipts: this._state.receipts.map((x) => (x.id === receiptId ? { ...x, undone: true } : x)) });
    return true;
  }

  /** Clear the card (not the receipts). */
  reset(): void {
    this.clearHold();
    this.pending = null;
    this.convo = null;
    this.set({ phase: 'idle' });
  }
}

function isQuestionish(s: string): boolean {
  return s.trim().endsWith('?');
}

function matchOptions(text: string, options: Option[]): Candidate[] {
  const toks = tokenize(text);
  const out: Candidate[] = [];
  for (const o of options) {
    let best = 0;
    for (const n of [o.label, ...(o.aliases ?? [])]) best = Math.max(best, matchPhrase(toks, n)?.score ?? 0);
    if (best > 0) out.push({ value: o.value, label: o.label, score: best });
  }
  return out.sort((a, b) => b.score - a.score);
}

/** The network fallback: POST {endpoint}/api/intent with the app key. */
export function httpResolver(endpoint: string, key: string, f: typeof fetch = globalThis.fetch?.bind(globalThis)): RemoteResolver {
  return async (req) => {
    if (!f) throw new Error('no fetch available');
    const res = await f(`${endpoint.replace(/\/$/, '')}/api/intent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
      body: JSON.stringify(req),
    });
    if (!res.ok) {
      const msg = await res.json().then((b: { error?: string }) => b.error).catch(() => undefined);
      throw new Error(msg ?? `HTTP ${res.status}`);
    }
    const body = (await res.json()) as RemoteChoice;
    return body;
  };
}

export { HOLD_MS };
