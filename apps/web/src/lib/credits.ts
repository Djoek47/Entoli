/**
 * Tokens: the one currency.
 *
 * You pay (a subscription, or a pack) and you get tokens. Anything that costs us
 * money (a model call, a voice minute, a sandbox) spends them, and says how
 * many. Unused tokens stay on the account. Looking at things, editing your
 * skill by hand, the map: free.
 *
 * Enforcement: tokens are required as soon as billing is configured
 * (STRIPE_SECRET_KEY), or when ENTOLI_REQUIRE_TOKENS=1. Without billing (local
 * development, tests) spends are still recorded, never refused. Admins
 * (ADMIN_LOGINS) are never refused, so they can test everything.
 */
import { and, desc, eq, sql } from 'drizzle-orm';
import type { DB } from '@/db';
import { apps, creditLedger, users } from '@/db/schema';

type UserRow = typeof users.$inferSelect;

/**
 * The economics, in one place.
 *
 * A token is worth what the subscription charges for it: price / tokens per period (by default $49 / 20,000 =
 * $0.00245). Each action's price in tokens = what it costs us to run (an ESTIMATE, from provider prices: update
 * ENTOLI_COST_ASSUMPTIONS when they change) × MARGIN, rounded up. Admins can override any single price with
 * ENTOLI_COSTS='{"interviewTurn": 15}'. docs/ECONOMICS.md explains every number.
 */
export const PRICE_USD = Number(process.env.ENTOLI_PRICE_CENTS ?? 4900) / 100;
export const TOKENS_PER_PERIOD = Number(process.env.ENTOLI_TOKENS_PER_PERIOD ?? 20_000);
export const TOKEN_VALUE_USD = PRICE_USD / TOKENS_PER_PERIOD;
export const MARGIN = Number(process.env.ENTOLI_MARGIN ?? 2.5);

/** What one of each action costs us to run, in USD (estimates; see docs/ECONOMICS.md). */
export const COST_ASSUMPTIONS_USD: Record<string, number> = {
  analyzeStatic: 0.003,      // download + static scan: compute only
  analyzeWithModel: 0.6,     // + one large model review of the scan (tens of thousands of tokens in, a long draft out)
  interviewTurn: 0.02,       // one model call: read the answer, phrase the next question
  liveVoiceMinute: 0.05,     // realtime speech in (mostly listening) + short spoken replies
  sandboxStart: 0.06,        // a disposable VM for up to 30 minutes
  integrationFile: 0.08,     // the model rewrites one file
  draftSkill: 0.06,          // the model drafts a skill from a description
  proposal: 0,               // deterministic, no model
  voiceToolTurn: 0.01,       // a small model call choosing among the dashboard's own acts
  speech: 0.004,             // one spoken line from the voice provider (a few seconds of natural speech)
  ...JSON.parse(process.env.ENTOLI_COST_ASSUMPTIONS ?? '{}'),
};

const priced = (usd: number) => (usd <= 0 ? 0 : Math.max(1, Math.ceil((usd * MARGIN) / TOKEN_VALUE_USD)));
const OVERRIDES = JSON.parse(process.env.ENTOLI_COSTS ?? '{}') as Record<string, number>;
const KEYS = ['analyzeStatic', 'analyzeWithModel', 'interviewTurn', 'liveVoiceMinute', 'sandboxStart', 'integrationFile', 'draftSkill', 'proposal', 'voiceToolTurn', 'speech'] as const;

/** What each action costs, in tokens. */
export const COSTS = Object.fromEntries(KEYS.map((k) => [k, Number.isFinite(OVERRIDES[k]) ? OVERRIDES[k]! : priced(COST_ASSUMPTIONS_USD[k] ?? 0)])) as Record<(typeof KEYS)[number], number>;
export type CostKey = keyof typeof COSTS;

export const TOKENS_PER_PERIOD_L2 = Number(process.env.ENTOLI_TOKENS_PER_PERIOD_L2 ?? 120_000);
export const PRICE_L2_USD = Number(process.env.ENTOLI_PRICE_L2_CENTS ?? 29900) / 100;
export const GRANTS = {
  /** Every paid subscription period, Layer 1. */
  subscription: TOKENS_PER_PERIOD,
  /** Every paid subscription period, Layer 2. */
  subscriptionL2: TOKENS_PER_PERIOD_L2,
  /** One top-up pack. */
  pack: Number(process.env.ENTOLI_TOKENS_PER_PACK ?? 10_000),
} as const;

export const LABELS: Record<CostKey, string> = {
  analyzeStatic: 'Read the code', analyzeWithModel: 'Read the code, with the model review', interviewTurn: 'Interview turn',
  liveVoiceMinute: 'Live voice minute', sandboxStart: 'Start a sandbox', integrationFile: 'Prepare a changed file',
  draftSkill: 'Draft a skill from a description', proposal: 'Propose what to expose', voiceToolTurn: 'Voice command understood by the AI', speech: 'A spoken line in a natural voice',
};

export class OutOfTokens extends Error {
  constructor(public need: number, public have: number) {
    super(`This needs ${need} tokens and you have ${have}. Top up in Billing.`);
  }
}

export const adminLogins = () => (process.env.ADMIN_LOGINS ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
export const isAdmin = (u: Pick<UserRow, 'login'> & Partial<Pick<UserRow, 'githubId'>>) => adminLogins().includes(u.login.toLowerCase())
  // Local development with no sign-in configured: the local dev user (githubId "dev") is the admin.
  || (u.githubId === 'dev' && process.env.NODE_ENV !== 'production')
  // Signed in with the admin access code (ENTOLI_ADMIN_CODE): no GitHub id can look like this.
  || u.githubId === 'code:admin';

export const tokensEnforced = () => !!process.env.STRIPE_SECRET_KEY || process.env.ENTOLI_REQUIRE_TOKENS === '1';

const ACTIVE = new Set(['active', 'trialing', 'past_due']);
export const subscribed = (u: Pick<UserRow, 'subscriptionStatus'>) => ACTIVE.has(u.subscriptionStatus ?? '');

/** May this person use the dashboard (beyond the billing page)? */
export function hasAccess(u: Pick<UserRow, 'login' | 'subscriptionStatus'>): boolean {
  if (isAdmin(u) || subscribed(u)) return true;
  return !tokensEnforced(); // no billing configured: open (development, previews)
}

export async function balance(db: DB, userId: string): Promise<number> {
  const [r] = await db.select({ n: sql<number>`coalesce(sum(${creditLedger.delta}), 0)::int` }).from(creditLedger).where(eq(creditLedger.userId, userId));
  return Number(r?.n ?? 0);
}

/** Add tokens. With a `ref`, the same grant is only ever applied once (webhooks are retried). */
export async function grant(db: DB, userId: string, delta: number, reason: string, ref?: string): Promise<boolean> {
  if (!Number.isInteger(delta) || delta <= 0) throw new Error('A grant is a positive whole number of tokens.');
  const rows = await db.insert(creditLedger).values({ userId, delta, reason, ...(ref ? { ref } : {}) }).onConflictDoNothing().returning({ id: creditLedger.id });
  return rows.length > 0;
}

/**
 * Spend tokens for an action. Refuses (OutOfTokens) when tokens are enforced and the
 * balance is too low, unless the person is an admin. Returns the balance after.
 */
export async function spend(db: DB, userId: string, what: CostKey, opts: { appId?: string; times?: number; note?: string } = {}): Promise<number> {
  const cost = COSTS[what] * Math.max(1, Math.floor(opts.times ?? 1));
  if (cost === 0) return balance(db, userId);
  const [u] = await db.select().from(users).where(eq(users.id, userId));
  if (!u) throw new Error('Unknown account.');
  const have = await balance(db, userId);
  if (tokensEnforced() && !isAdmin(u) && have < cost) throw new OutOfTokens(cost, have);
  await db.insert(creditLedger).values({ userId, delta: -cost, reason: opts.note ? `${LABELS[what]}: ${opts.note}` : LABELS[what], ...(opts.appId ? { appId: opts.appId } : {}) });
  return have - cost;
}

/** Spend on behalf of an app's owner. */
export async function spendForApp(db: DB, appId: string, what: CostKey, opts: { times?: number; note?: string } = {}): Promise<number> {
  const [a] = await db.select({ ownerId: apps.ownerId }).from(apps).where(eq(apps.id, appId));
  if (!a) throw new Error('Unknown app.');
  return spend(db, a.ownerId, what, { ...opts, appId });
}

export function ledger(db: DB, userId: string, limit = 30) {
  return db.select().from(creditLedger).where(eq(creditLedger.userId, userId)).orderBy(desc(creditLedger.createdAt)).limit(limit);
}

/** The account's subscription changed: record it, and open or close the paid features on every app it owns. */
export async function setSubscription(db: DB, userId: string, sub: { id: string | null; status: string; currentPeriodEnd?: Date | null; tier?: 'l1' | 'l2' }) {
  const tier = sub.tier ?? 'l2';
  await db.update(users).set({ subscriptionId: sub.id, subscriptionStatus: sub.status, currentPeriodEnd: sub.currentPeriodEnd ?? null, tier: ACTIVE.has(sub.status) ? tier : null }).where(eq(users.id, userId));
  const plan = ACTIVE.has(sub.status) ? tier : 'developer';
  await db.update(apps).set({ plan }).where(and(eq(apps.ownerId, userId)));
}

/** For code that reports problems as { error }: spend, or say why not. */
export async function charge(db: DB, appId: string, what: CostKey, opts: { times?: number; note?: string } = {}): Promise<string | null> {
  try { await spendForApp(db, appId, what, opts); return null; }
  catch (e) { if (e instanceof OutOfTokens) return e.message; throw e; }
}

/** May this account build Layer 2 apps (Entoli's AI answers)? */
export const layer2Allowed = (u: Pick<UserRow, 'login' | 'githubId' | 'subscriptionStatus' | 'tier'>) => isAdmin(u) || !tokensEnforced() || (subscribed(u) && u.tier === 'l2');

export async function tierList() {
  const { tiers } = await import('./tiers');
  const { MANAGED_SETUP_FROM_USD } = await import('./plans');
  return tiers({ l1Usd: PRICE_USD, l2Usd: PRICE_L2_USD, l1Tokens: TOKENS_PER_PERIOD, l2Tokens: TOKENS_PER_PERIOD_L2, teamsFromUsd: MANAGED_SETUP_FROM_USD });
}
