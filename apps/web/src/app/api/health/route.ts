// GET /api/health — is the deployment up, and can it reach its database? No data, no secrets: safe for uptime
// monitors and the smoke test. `database` is 'ok', 'not set' or 'unreachable'; `tables` says whether migrations ran.
import { NextResponse } from 'next/server';
import { sql } from 'drizzle-orm';
import { databaseUrl, getDb } from '@/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!databaseUrl()) return NextResponse.json({ ok: true, database: 'not set' });
  try {
    const db = await getDb();
    const r = await db.execute(sql`select to_regclass('public.briefs') is not null as ok`);
    const rows = (Array.isArray(r) ? r : (r as { rows?: unknown[] }).rows ?? []) as { ok: boolean }[];
    return NextResponse.json({ ok: true, database: 'ok', tables: !!rows[0]?.ok });
  } catch {
    return NextResponse.json({ ok: true, database: 'unreachable' });
  }
}
