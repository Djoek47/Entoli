// On Vercel, bring the database up to date before the build, so a new deployment never runs on old tables.
// Skipped locally and when no database is set (the build still succeeds; the Setup checklist says what is missing).
// Migrations are idempotent: already-applied ones are skipped.
import { spawnSync } from 'node:child_process';

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL || process.env.POSTGRES_URL_NON_POOLING || process.env.POSTGRES_URL;
if (!process.env.VERCEL) { console.log('migrate-on-deploy: not on Vercel, skipped'); process.exit(0); }
if (!url) { console.log('migrate-on-deploy: no DATABASE_URL, skipped'); process.exit(0); }
const r = spawnSync(process.execPath, ['scripts/migrate.mjs'], { stdio: 'inherit', env: { ...process.env, DATABASE_URL: url } });
process.exit(r.status ?? 1);
