import { bigint, boolean, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';

const id = () => text('id').primaryKey().$defaultFn(() => crypto.randomUUID());
const created = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

export const users = pgTable('users', {
  id: id(),
  githubId: text('github_id').notNull(),
  login: text('login').notNull(),
  name: text('name'),
  email: text('email'),
  avatarUrl: text('avatar_url'),
  stripeCustomerId: text('stripe_customer_id'),
  /** The account subscription (one per person): what gives access and grants tokens every period. */
  subscriptionId: text('subscription_id'),
  subscriptionStatus: text('subscription_status'),
  /** Which tier the subscription is: Layer 1 (skill) or Layer 2 (skill + integration). */
  tier: text('tier').$type<'l1' | 'l2'>(),
  currentPeriodEnd: timestamp('current_period_end', { withTimezone: true }),
  /** Live voice used outside any one app (the dashboard home, the website), in seconds: charged per started minute. */
  voiceSeconds: integer('voice_seconds').notNull().default(0),
  createdAt: created(),
}, (t) => [uniqueIndex('users_github_id').on(t.githubId)]);

/**
 * Tokens: every grant (a paid period, a pack, an admin gift) and every spend (an analysis, an interview turn, a
 * sandbox) is one row. The balance is the sum. `ref` makes grants idempotent (a Stripe invoice is granted once).
 */
export const creditLedger = pgTable('credit_ledger', {
  id: id(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  delta: integer('delta').notNull(),
  reason: text('reason').notNull(),
  ref: text('ref'),
  appId: text('app_id'),
  createdAt: created(),
}, (t) => [uniqueIndex('credit_ledger_ref').on(t.ref)]);

export const PLANS = ['developer', 'l1', 'l2'] as const;
export type PlanId = (typeof PLANS)[number];

export const apps = pgTable('apps', {
  id: id(),
  ownerId: text('owner_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  repo: text('repo'),
  /** A folder inside the repository (a monorepo's app): the sandbox and the rebuild start there. */
  subdir: text('subdir'),
  /** How deep Entoli goes, chosen at the start: L1 menus (some features), L2 deep (the AI woven in), L3 full control (the AI runs the app). */
  level: text('level').$type<'L1' | 'L2' | 'L3'>().notNull().default('L1'),
  /** How people talk to it: text (Layer 1 only), voice (Base: spoken, it acts) or max (it also speaks back). */
  voice: text('voice').$type<'text' | 'voice' | 'max'>().notNull().default('voice'),
  /** Scheduled briefs: where Entoli fetches the app's facts, and at what hour (UTC) each day. Null: no schedule. */
  briefUrl: text('brief_url'),
  briefHour: integer('brief_hour'),
  installationId: text('installation_id'),
  plan: text('plan').$type<PlanId>().notNull().default('developer'),
  /** One Stripe customer per app: meters aggregate per customer, so apps never share usage. */
  stripeCustomerId: text('stripe_customer_id'),
  stripeSubscriptionId: text('stripe_subscription_id'),
  subscriptionStatus: text('subscription_status'),
  skill: jsonb('skill'),
  skillStatus: text('skill_status').$type<'none' | 'draft' | 'published'>().notNull().default('none'),
  previewUrl: text('preview_url'),
  /** Where this app came from: an existing repo (default), a blank start, or a rebuild of an existing app on Entoli (the original stays in `repo`). */
  origin: jsonb('origin').$type<{ kind: 'existing' | 'blank' | 'rebuild'; description?: string; template?: 'static' | 'vite' | 'next' }>(),
  /** The latest "what should Entoli take over?" proposal, and what accepting it changed. */
  proposal: jsonb('proposal').$type<{ items: unknown[]; spoken: string; createdAt: string; applied?: Record<string, string | null> }>(),
  /** The app's design system: what was extracted from the code and from the running app, plus the tweaks applied on top. */
  design: jsonb('design').$type<{ static: unknown | null; runtime: unknown | null; tweaks: string[]; extractedAt: string }>(),
  /** Origins allowed to use this app's key from a browser. Empty: any origin. */
  allowedOrigins: jsonb('allowed_origins').$type<string[]>().notNull().default([]),
  createdAt: created(),
}, (t) => [index('apps_owner').on(t.ownerId)]);

export const apiKeys = pgTable('api_keys', {
  id: id(),
  appId: text('app_id').notNull().references(() => apps.id, { onDelete: 'cascade' }),
  label: text('label').notNull().default('default'),
  /** First characters, shown in the dashboard: ek_live_ab12… */
  prefix: text('prefix').notNull(),
  /** sha256 of the full key. The key itself is never stored. */
  hash: text('hash').notNull(),
  createdAt: created(),
  lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
}, (t) => [uniqueIndex('api_keys_hash').on(t.hash), index('api_keys_app').on(t.appId)]);

/** One row per app per calendar month (UTC). */
export const usage = pgTable('usage', {
  appId: text('app_id').notNull().references(() => apps.id, { onDelete: 'cascade' }),
  period: text('period').notNull(),
  textIntents: integer('text_intents').notNull().default(0),
  voiceTurns: integer('voice_turns').notNull().default(0),
  modelCalls: integer('model_calls').notNull().default(0),
  /** Voice-tool turns in the dashboard (L2 plan quota). */
  toolTurns: integer('tool_turns').notNull().default(0),
  /** Always-on voice conversation, seconds (L2 plan quota). */
  liveSeconds: integer('live_seconds').notNull().default(0),
  tokensIn: bigint('tokens_in', { mode: 'number' }).notNull().default(0),
  tokensOut: bigint('tokens_out', { mode: 'number' }).notNull().default(0),
  /** Our model cost, in micro-dollars. */
  costMicros: bigint('cost_micros', { mode: 'number' }).notNull().default(0),
  /** What has already been reported to Stripe, so reports are deltas. */
  reportedVoice: integer('reported_voice').notNull().default(0),
  reportedOverage: integer('reported_overage').notNull().default(0),
}, (t) => [primaryKey({ columns: [t.appId, t.period] })]);

export const analyses = pgTable('analyses', {
  id: id(),
  appId: text('app_id').notNull().references(() => apps.id, { onDelete: 'cascade' }),
  status: text('status').$type<'queued' | 'running' | 'done' | 'failed'>().notNull().default('queued'),
  filesScanned: integer('files_scanned').notNull().default(0),
  tokensIn: integer('tokens_in').notNull().default(0),
  tokensOut: integer('tokens_out').notNull().default(0),
  costMicros: integer('cost_micros').notNull().default(0),
  usedModel: boolean('used_model').notNull().default(false),
  log: jsonb('log').$type<string[]>().notNull().default([]),
  /** Where each act lives in the code: { actName: [{ file, line, component, handler }] }. */
  sources: jsonb('sources').$type<Record<string, { file: string; line: number; component?: string; handler?: string }[]>>(),
  /** What kind of app this is and how to make it operable by intent (the analyzer's inspect plan). */
  plan: jsonb('plan').$type<Record<string, unknown>>(),
  error: text('error'),
  createdAt: created(),
  finishedAt: timestamp('finished_at', { withTimezone: true }),
});

export const managedRequests = pgTable('managed_requests', {
  id: id(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  appId: text('app_id').references(() => apps.id, { onDelete: 'set null' }),
  status: text('status').$type<'pending_payment' | 'paid' | 'in_progress' | 'done' | 'cancelled'>().notNull().default('pending_payment'),
  stripeSessionId: text('stripe_session_id'),
  notes: text('notes'),
  createdAt: created(),
});

export type IntegrationChange = {
  id: string; title: string; file: string; diff: string; content: string;
  status: 'pending' | 'approved' | 'rejected';
  /** Git blob id of the file as read (null for new files): the PR refuses files that changed since. */
  baseSha?: string | null;
  /** Projects only: the file's content in the project when this change was submitted (null = it did not exist), so un-approving can put it back. */
  base?: string | null;
  summary?: string;
};

export const integrations = pgTable('integrations', {
  id: id(),
  appId: text('app_id').notNull().references(() => apps.id, { onDelete: 'cascade' }),
  answers: jsonb('answers').$type<Record<string, unknown>>().notNull().default({}),
  changes: jsonb('changes').$type<IntegrationChange[]>().notNull().default([]),
  status: text('status').$type<'interview' | 'generating' | 'generated' | 'pr_opened' | 'merged' | 'failed'>().notNull().default('interview'),
  prUrl: text('pr_url'),
  error: text('error'),
  createdAt: created(),
});

export const testRuns = pgTable('test_runs', {
  id: id(),
  appId: text('app_id').notNull().references(() => apps.id, { onDelete: 'cascade' }),
  url: text('url').notNull(),
  coverage: integer('coverage').notNull().default(0),
  report: jsonb('report'),
  createdAt: created(),
});

/** Fixed-window rate limit counters (per key per minute). */
export const rateLimits = pgTable('rate_limits', {
  bucket: text('bucket').primaryKey(),
  count: integer('count').notNull().default(0),
  resetAt: timestamp('reset_at', { withTimezone: true }).notNull(),
});

/** Tokens that let a developer's own coding agent (Claude Code, Cursor) use the Entoli MCP server. Hashed at rest. */
export const mcpTokens = pgTable('mcp_tokens', {
  id: id(),
  appId: text('app_id').notNull().references(() => apps.id, { onDelete: 'cascade' }),
  label: text('label').notNull().default('agent'),
  prefix: text('prefix').notNull(),
  hash: text('hash').notNull(),
  createdAt: created(),
  lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
}, (t) => [uniqueIndex('mcp_tokens_hash').on(t.hash), index('mcp_tokens_app').on(t.appId)]);

/** What the developer's agent reports and submits, for the dashboard and the voice conversation. */
export const agentEvents = pgTable('agent_events', {
  id: id(),
  appId: text('app_id').notNull().references(() => apps.id, { onDelete: 'cascade' }),
  kind: text('kind').$type<'progress' | 'submit' | 'refused'>().notNull(),
  act: text('act'),
  status: text('status'),
  note: text('note'),
  createdAt: created(),
}, (t) => [index('agent_events_app').on(t.appId, t.createdAt)]);

/** A running (or finished) test sandbox: the developer's app with the Entoli layer applied. */
export const sandboxes = pgTable('sandboxes', {
  id: id(),
  appId: text('app_id').notNull().references(() => apps.id, { onDelete: 'cascade' }),
  provider: text('provider').notNull(),
  remoteId: text('remote_id'),
  url: text('url'),
  /** 'new' is the app being built; 'original' is the app it was copied from (kept for comparison). */
  role: text('role').$type<'new' | 'original'>().notNull().default('new'),
  status: text('status').$type<'booting' | 'ready' | 'failed' | 'stopped'>().notNull().default('booting'),
  log: jsonb('log').$type<string[]>().notNull().default([]),
  /** Which integration changes were applied, and whether each was still waiting for approval. */
  applied: jsonb('applied').$type<{ file: string; status: 'approved' | 'pending' }[]>(),
  /** Map walk and phrase checks. */
  results: jsonb('results'),
  error: text('error'),
  createdAt: created(),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
}, (t) => [index('sandboxes_app').on(t.appId, t.createdAt)]);

/** The files of a project built on Entoli (blank start or rebuild). Nothing here is in any repository until exported. */
export const projectFiles = pgTable('project_files', {
  id: id(),
  appId: text('app_id').notNull().references(() => apps.id, { onDelete: 'cascade' }),
  path: text('path').notNull(),
  content: text('content').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex('project_files_path').on(t.appId, t.path)]);

/** The interview: what Entoli has learned about an app by asking its owner (one per app). */
export const interviews = pgTable('interviews', {
  appId: text('app_id').primaryKey().references(() => apps.id, { onDelete: 'cascade' }),
  state: jsonb('state').notNull(),
  context: integer('context').notNull().default(0),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** What the owner said after trying a voice menu in the preview: the integration is only finished with feedback. */
export const feedback = pgTable('feedback', {
  id: id(),
  appId: text('app_id').notNull().references(() => apps.id, { onDelete: 'cascade' }),
  act: text('act').notNull(),
  verdict: text('verdict').$type<'good' | 'fix'>().notNull(),
  note: text('note'),
  createdAt: created(),
}, (t) => [index('feedback_app').on(t.appId)]);

/**
 * Layer 3 roles: requests waiting for someone's yes (a child asked; a parent decides). The app sends them with its
 * key; the owner decides in the dashboard (or by voice); the app picks up decided ones and runs the approved ones.
 */
export const approvals = pgTable('approvals', {
  id: id(),
  appId: text('app_id').notNull().references(() => apps.id, { onDelete: 'cascade' }),
  by: text('by'),
  approvers: jsonb('approvers').$type<string[]>().notNull(),
  said: text('said').notNull(),
  summary: text('summary').notNull(),
  steps: jsonb('steps').$type<{ act: string; values: Record<string, unknown> }[]>().notNull(),
  status: text('status').$type<'pending' | 'approved' | 'declined' | 'done' | 'closed'>().notNull().default('pending'),
  createdAt: created(),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
}, (t) => [index('approvals_app').on(t.appId, t.status)]);

/** Layer 3 briefs written by Entoli (from facts an app sent, or fetched on its schedule). Devices pick up the latest. */
export const briefs = pgTable('briefs', {
  id: id(),
  appId: text('app_id').notNull().references(() => apps.id, { onDelete: 'cascade' }),
  say: text('say').notNull(),
  steps: jsonb('steps').$type<{ act: string; slots: Record<string, string> }[]>().notNull(),
  createdAt: created(),
}, (t) => [index('briefs_app').on(t.appId, t.createdAt)]);
