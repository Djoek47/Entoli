// Opt-in: a real Postgres (what Supabase runs). ENTOLI_PG_URL=postgres://… pnpm vitest run test/live
import { describe, expect, it } from 'vitest';

describe.skipIf(!process.env.ENTOLI_PG_URL)('a real Postgres through the non-Neon driver', () => {
  it('creates a user and an app, reads them back', async () => {
    process.env.DATABASE_URL = process.env.ENTOLI_PG_URL;
    const { getDb } = await import('@/db');
    const { createApp, getApp, upsertUser } = await import('@/lib/apps');
    const db = await getDb();
    const u = await upsertUser(db, { githubId: `pg${Date.now()}`, login: 'pg' });
    const { app } = await createApp(db, u.id, { name: 'On Postgres', repo: 'acme/x#apps/web' });
    expect((await getApp(db, u.id, app.id))).toMatchObject({ name: 'On Postgres', repo: 'acme/x', subdir: 'apps/web' });
  });
});
