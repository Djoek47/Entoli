// Apply drizzle/ migrations to DATABASE_URL: Neon, Supabase or any Postgres. Local PGlite migrates itself on start.
const url = process.env.DATABASE_URL;
if (!url) { console.error('DATABASE_URL is not set'); process.exit(1); }
if (/\.neon\.tech(:|\/|$)|neon\.build/.test(url)) {
  const { neon } = await import('@neondatabase/serverless');
  const { drizzle } = await import('drizzle-orm/neon-http');
  const { migrate } = await import('drizzle-orm/neon-http/migrator');
  await migrate(drizzle(neon(url)), { migrationsFolder: 'drizzle' });
} else {
  // Supabase: use the SESSION pooler (port 5432) or the direct connection for migrations, not the :6543 transaction pooler.
  const { default: postgres } = await import('postgres');
  const { drizzle } = await import('drizzle-orm/postgres-js');
  const { migrate } = await import('drizzle-orm/postgres-js/migrator');
  const sql = postgres(url, { max: 1, prepare: false, ssl: /localhost|127\.0\.0\.1/.test(url) ? false : 'require' });
  await migrate(drizzle(sql), { migrationsFolder: 'drizzle' });
  await sql.end();
}
console.log('migrated');
