/**
 * Layer 3 briefs written by Entoli: "Three chores are overdue. Shall I move them to tomorrow?"
 *
 * From facts the app sends (POST /api/briefs), or fetched by Entoli each day at the app's hour from the address the
 * owner set (the hourly job, /api/cron/briefs). The AI only proposes declared features; the device shows the brief as
 * a plan that waits for a yes (GET /api/briefs, pickUpBrief() in the SDK).
 */
import { and, desc, eq, gt, isNotNull } from 'drizzle-orm';
import { hasAnthropicKey } from '@entoli/analyzer';
import { isIP } from 'node:net';
import { lookup } from 'node:dns/promises';
import type { DB } from '@/db';
import { apps, briefs } from '@/db/schema';
import { appByKey, skillOf } from './apps';
import { charge } from './credits';
import { admitPlan, candidates, claudeChooser, type Chooser } from './intent';

type AppRow = typeof apps.$inferSelect;
const MAX_FACTS = 20;

export function cleanFacts(raw: unknown): string[] {
  const list = Array.isArray(raw) ? raw : raw && typeof raw === 'object' && Array.isArray((raw as { facts?: unknown }).facts) ? (raw as { facts: unknown[] }).facts : [];
  return list.filter((f): f is string => typeof f === 'string' && !!f.trim()).slice(0, MAX_FACTS).map((f) => f.trim().slice(0, 300));
}

/** Have the AI write a brief from the facts, and keep it. Null when nothing needs attention (or no model). */
export async function writeBrief(db: DB, app: AppRow, facts: string[], deps: { choose?: Chooser; modelAvailable?: boolean } = {}): Promise<{ id: string; say: string } | null> {
  const skill = skillOf(app);
  if (!skill || !facts.length || skill.layer === 'L1') return null;
  if (!(deps.modelAvailable ?? hasAnthropicKey())) return null;
  const acts = candidates(skill, skill.acts.map((a) => ({ name: a.name, slots: {} })));
  if (!acts.length) return null;
  const out = await charge(db, app.id, 'voiceToolTurn', { note: 'brief' });
  if (out) return null;
  const r = await (deps.choose ?? claudeChooser)({ phrase: '(brief)', acts, appName: skill.app.name, plan: true, facts });
  const c = admitPlan(r.choice, acts);
  const say = (c.say ?? '').trim();
  if (!say) return null;
  const steps = c.steps ?? (c.act ? [{ act: c.act, slots: c.slots }] : []);
  const [row] = await db.insert(briefs).values({ appId: app.id, say, steps }).returning({ id: briefs.id });
  return { id: row!.id, say };
}

/** From the app: write a brief now from its facts. */
export async function briefFromApp(db: DB, key: string | null, body: unknown, deps: Parameters<typeof writeBrief>[3] = {}) {
  const app = key ? await appByKey(db, key) : null;
  if (!app) return { status: 401, body: { error: 'invalid or revoked app key' } };
  const facts = cleanFacts(body);
  if (!facts.length) return { status: 400, body: { error: 'facts must be a non-empty list of strings' } };
  const b = await writeBrief(db, app, facts, deps);
  return { status: 200, body: b ? { id: b.id, say: b.say } : { id: null, reason: 'nothing needs attention' } };
}

/** From a device: the newest brief written after `since` (ms), if any. */
export async function latestBrief(db: DB, key: string | null, since: number) {
  const app = key ? await appByKey(db, key) : null;
  if (!app) return { status: 401, body: { error: 'invalid or revoked app key' } };
  const [b] = await db.select().from(briefs).where(and(eq(briefs.appId, app.id), gt(briefs.createdAt, new Date(Number.isFinite(since) ? since : 0)))).orderBy(desc(briefs.createdAt)).limit(1);
  return { status: 200, body: { brief: b ? { id: b.id, say: b.say, steps: b.steps, at: b.createdAt.getTime() } : null } };
}

/** Only public https addresses: never this server, the cloud's metadata address or a private network. */
export function safeFactsUrl(raw: string): URL | null {
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== 'https:' || u.username || u.password) return null;
  const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.internal') || h.endsWith('.local')) return null;
  if (isIP(h)) {
    if (/^(10\.|127\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(h)) return null;
    if (h === '::1' || /^f[cd]|^fe80/i.test(h)) return null;
  }
  return u;
}

const PRIVATE = /^(10\.|127\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/;
/** A name that resolves to a private address is refused too (not only a private address written out). */
export async function resolvesPublic(host: string, resolve: (h: string) => Promise<{ address: string }[]> = (h) => lookup(h, { all: true })): Promise<boolean> {
  if (isIP(host)) return true; // already checked by safeFactsUrl
  const addrs = await resolve(host).catch(() => []);
  return addrs.length > 0 && addrs.every((a) => !PRIVATE.test(a.address) && a.address !== '::1' && !/^f[cd]|^fe80|^::ffff:(10|127|192\.168|169\.254)\./i.test(a.address));
}

/** The hourly job: for each app whose hour it is, fetch its facts and write a brief. */
export async function runScheduledBriefs(db: DB, now = new Date(), deps: { fetch?: typeof fetch; choose?: Chooser; modelAvailable?: boolean; resolvesPublic?: (h: string) => Promise<boolean> } = {}): Promise<{ app: string; ok: boolean; note: string }[]> {
  const due = await db.select().from(apps).where(and(isNotNull(apps.briefUrl), eq(apps.briefHour, now.getUTCHours())));
  const f = deps.fetch ?? fetch;
  const out: { app: string; ok: boolean; note: string }[] = [];
  for (const app of due) {
    const url = safeFactsUrl(app.briefUrl ?? '');
    if (!url || !(await (deps.resolvesPublic ?? resolvesPublic)(url.hostname))) { out.push({ app: app.id, ok: false, note: 'unsafe address' }); continue; }
    try {
      const res = await f(url, { headers: { accept: 'application/json', 'user-agent': 'Entoli-briefs' }, redirect: 'error', signal: AbortSignal.timeout(10_000) });
      if (!res.ok) { out.push({ app: app.id, ok: false, note: `HTTP ${res.status}` }); continue; }
      const text = await res.text();
      if (text.length > 50_000) { out.push({ app: app.id, ok: false, note: 'too large' }); continue; }
      const b = await writeBrief(db, app, cleanFacts(JSON.parse(text)), deps);
      out.push({ app: app.id, ok: true, note: b ? 'brief written' : 'nothing needs attention' });
    } catch (e) {
      out.push({ app: app.id, ok: false, note: (e as Error).message.slice(0, 120) });
    }
  }
  return out;
}

/** The owner sets (or clears) the schedule. */
export async function setBriefSchedule(db: DB, appId: string, url: string, hour: number): Promise<string | null> {
  if (!url.trim()) { await db.update(apps).set({ briefUrl: null, briefHour: null }).where(eq(apps.id, appId)); return null; }
  if (!safeFactsUrl(url.trim())) return 'Use a public https address.';
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) return 'Choose an hour between 0 and 23.';
  await db.update(apps).set({ briefUrl: url.trim().slice(0, 500), briefHour: hour }).where(eq(apps.id, appId));
  return null;
}
