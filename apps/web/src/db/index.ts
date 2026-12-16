/**
 * Database. Production: any Postgres in DATABASE_URL: Neon (its HTTP driver) or Supabase / plain
 * Postgres (the `postgres` driver; Supabase's pooler needs prepared statements off).
 * Local dev and tests: PGlite, Postgres compiled to WASM, in-process, so the
 * dashboard runs with no account at all. Same schema, same migrations.
 */
import os from 'node:os';
import path from 'node:path';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import * as schema from './schema';

export type DB = PgliteDatabase<typeof schema>;

// Kept on globalThis so Next's dev reloads reuse one PGlite instance.
const g = globalThis as unknown as { __entoliDb?: Promise<DB> | null };
let dbPromise: Promise<DB> | null = g.__entoliDb ?? null;

async function pglite(dataDir?: string): Promise<DB> {
  const { PGlite } = await import('@electric-sql/pglite');
  const { drizzle } = await import('drizzle-orm/pglite');
  const { migrate } = await import('drizzle-orm/pglite/migrator');
  if (dataDir) (await import('node:fs')).mkdirSync(dataDir, { recursive: true });
  const client = new PGlite(dataDir);
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: path.join(process.cwd(), 'drizzle') });
  return db;
}

async function neon(url: string): Promise<DB> {
  const { neon } = await import('@neondatabase/serverless');
  const { drizzle } = await import('drizzle-orm/neon-http');
  // The two drivers expose the same query builder; transactions are not used.
  return drizzle(neon(url), { schema }) as unknown as DB;
}

/** Supabase, RDS, a local Postgres: anything that is not a Neon URL. */
async function postgresJs(url: string): Promise<DB> {
  const { default: postgres } = await import('postgres');
  const { drizzle } = await import('drizzle-orm/postgres-js');
  // Transaction-mode poolers (Supabase on :6543, PgBouncer) do not keep prepared statements.
  const client = postgres(url, { prepare: false, max: 5, idle_timeout: 20, ssl: /localhost|127\.0\.0\.1/.test(url) ? false : 'require' });
  return drizzle(client, { schema }) as unknown as DB;
}

export const isNeonUrl = (url: string) => /\.neon\.tech(:|\/|$)|neon\.build/.test(url);

/** The connection string: DATABASE_URL, or POSTGRES_URL (Vercel's Neon and Supabase integrations set it too). */
export const databaseUrl = (env: Record<string, string | undefined> = process.env) => env.DATABASE_URL || env.POSTGRES_URL || undefined;

export function getDb(): Promise<DB> {
  if (!dbPromise) {
    const url = databaseUrl();
    if (url) dbPromise = isNeonUrl(url) ? neon(url) : postgresJs(url);
    else if (process.env.NODE_ENV === 'production' && !process.env.ENTOLI_ALLOW_PGLITE) {
      throw new Error('DATABASE_URL is not set. Add a Postgres connection string (Supabase or Neon).');
    } else dbPromise = pglite(process.env.PGLITE_DIR ?? path.join(os.homedir(), '.entoli', 'dev', 'pglite'));
    g.__entoliDb = dbPromise;
  }
  return dbPromise;
}

/** A fresh in-memory database, for tests. */
export function memoryDb(): Promise<DB> {
  return pglite();
}

export { schema };
