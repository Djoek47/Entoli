import { redirect } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { users } from '@/db/schema';
import { upsertUser } from './apps';
import { auth, authConfigured } from './auth';

/**
 * The signed-in user, or a redirect to /login.
 * DEV ONLY: with no GitHub OAuth configured and not in production, a local
 * "dev" user is used so the dashboard can be tried without any account.
 */
export async function requireUser() {
  const db = await getDb();
  if (!authConfigured && process.env.NODE_ENV !== 'production') {
    return upsertUser(db, { githubId: 'dev', login: 'dev', name: 'Local developer' });
  }
  const s = (await auth()) as { uid?: string } | null;
  if (!s?.uid) redirect('/login');
  const [u] = await db.select().from(users).where(eq(users.id, s.uid));
  if (!u) redirect('/login');
  return u;
}

/** The signed-in user, who must also have access (paid, admin, or billing not set up): otherwise to the paywall. */
export async function requireMember() {
  const u = await requireUser();
  const { hasAccess } = await import('./credits');
  if (!hasAccess(u)) redirect('/dashboard/billing?paywall=1');
  return u;
}

/** The signed-in user if there is one (public pages: no redirect). */
export async function optionalUser() {
  const db = await getDb();
  if (!authConfigured && process.env.NODE_ENV !== 'production') return upsertUser(db, { githubId: 'dev', login: 'dev', name: 'Local developer' });
  const s = (await auth()) as { uid?: string } | null;
  if (!s?.uid) return null;
  const [u] = await db.select().from(users).where(eq(users.id, s.uid));
  return u ?? null;
}
