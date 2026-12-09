/**
 * Requests waiting for someone's yes (Layer 3 roles). The app sends them with its public key (POST /api/approvals);
 * the owner sees them in the dashboard and approves or declines; the app polls (GET /api/approvals) and runs the
 * approved ones on the device with approve(), which checks every step again. Nothing runs on the server.
 */
import { and, desc, eq, inArray } from 'drizzle-orm';
import type { DB } from '@/db';
import { approvals } from '@/db/schema';
import { appByKey, skillOf } from './apps';

type Row = typeof approvals.$inferSelect;
const MAX_PENDING = 50;

/** From the app: store a request. Only acts the published skill declares; values kept as data. */
export async function createApproval(db: DB, key: string | null, body: unknown): Promise<{ status: number; body: Record<string, unknown> }> {
  const app = key ? await appByKey(db, key) : null;
  if (!app) return { status: 401, body: { error: 'invalid or revoked app key' } };
  const skill = skillOf(app);
  const b = (body ?? {}) as Record<string, unknown>;
  const declared = new Set((skill?.acts ?? []).map((a) => a.name));
  const steps = Array.isArray(b.steps) ? (b.steps as { act?: unknown; values?: unknown }[]).slice(0, 8) : [];
  if (!steps.length || !steps.every((s) => typeof s.act === 'string' && declared.has(s.act))) return { status: 400, body: { error: 'steps must name acts this app declares' } };
  const approvers = Array.isArray(b.approvers) ? (b.approvers as unknown[]).filter((x): x is string => typeof x === 'string').slice(0, 5).map((x) => x.slice(0, 40)) : [];
  if (!approvers.length) return { status: 400, body: { error: 'approvers required' } };
  const pending = await db.select({ id: approvals.id }).from(approvals).where(and(eq(approvals.appId, app.id), eq(approvals.status, 'pending')));
  if (pending.length >= MAX_PENDING) return { status: 429, body: { error: 'too many requests waiting' } };
  const [row] = await db.insert(approvals).values({
    appId: app.id,
    by: typeof b.by === 'string' ? b.by.slice(0, 40) : null,
    approvers,
    said: String(b.said ?? '').slice(0, 500),
    summary: String(b.summary ?? '').slice(0, 500) || steps.map((s) => s.act).join(' · '),
    steps: steps.map((s) => ({ act: s.act as string, values: s.values && typeof s.values === 'object' ? (JSON.parse(JSON.stringify(s.values)) as Record<string, unknown>) : {} })),
  }).returning();
  return { status: 201, body: { id: row!.id, status: 'pending' } };
}

/** From the app: the decided requests not yet run. Approved ones are marked done once handed over. */
export async function decidedApprovals(db: DB, key: string | null): Promise<{ status: number; body: Record<string, unknown> }> {
  const app = key ? await appByKey(db, key) : null;
  if (!app) return { status: 401, body: { error: 'invalid or revoked app key' } };
  const rows = await db.select().from(approvals).where(and(eq(approvals.appId, app.id), inArray(approvals.status, ['approved', 'declined'])));
  // Handed over: approved ones become done (they run on the device), declined ones closed.
  const ids = (st: string) => rows.filter((r) => r.status === st).map((r) => r.id);
  if (ids('approved').length) await db.update(approvals).set({ status: 'done' }).where(inArray(approvals.id, ids('approved')));
  if (ids('declined').length) await db.update(approvals).set({ status: 'closed' }).where(inArray(approvals.id, ids('declined')));
  return { status: 200, body: { decided: rows.map((r) => ({ id: r.id, approved: r.status === 'approved', by: r.by, approvers: r.approvers, said: r.said, summary: r.summary, steps: r.steps })) } };
}

/** For the dashboard. */
export function listApprovals(db: DB, appId: string, status: Row['status'] | Row['status'][] = 'pending') {
  const st = Array.isArray(status) ? status : [status];
  return db.select().from(approvals).where(and(eq(approvals.appId, appId), inArray(approvals.status, st))).orderBy(desc(approvals.createdAt)).limit(100);
}

export async function decide(db: DB, appId: string, id: string, approve: boolean): Promise<boolean> {
  const r = await db.update(approvals).set({ status: approve ? 'approved' : 'declined', decidedAt: new Date() })
    .where(and(eq(approvals.id, id), eq(approvals.appId, appId), eq(approvals.status, 'pending'))).returning({ id: approvals.id });
  return r.length > 0;
}

/** From a parent's device: the requests waiting for this role (the app vouches for the role, as it does in the SDK). */
export async function pendingForRole(db: DB, key: string | null, role: string) {
  const app = key ? await appByKey(db, key) : null;
  if (!app) return { status: 401, body: { error: 'invalid or revoked app key' } };
  const rows = await listApprovals(db, app.id);
  return { status: 200, body: { pending: rows.filter((r) => r.approvers.includes(role)).map((r) => ({ id: r.id, by: r.by, approvers: r.approvers, said: r.said, summary: r.summary, steps: r.steps })) } };
}

/** From a parent's device: yes or no, by someone whose role is one of the request's approvers. */
export async function decideFromApp(db: DB, key: string | null, body: unknown) {
  const app = key ? await appByKey(db, key) : null;
  if (!app) return { status: 401, body: { error: 'invalid or revoked app key' } };
  const b = (body ?? {}) as { id?: unknown; approve?: unknown; role?: unknown };
  if (typeof b.id !== 'string' || typeof b.approve !== 'boolean' || typeof b.role !== 'string') return { status: 400, body: { error: 'id, approve and role required' } };
  const [row] = await db.select().from(approvals).where(and(eq(approvals.id, b.id), eq(approvals.appId, app.id)));
  if (!row) return { status: 404, body: { error: 'no such request' } };
  if (!row.approvers.includes(b.role)) return { status: 403, body: { error: `only ${row.approvers.join(' or ')} can decide this` } };
  return (await decide(db, app.id, row.id, b.approve)) ? { status: 200, body: { id: row.id, status: b.approve ? 'approved' : 'declined' } } : { status: 409, body: { error: 'already decided' } };
}
