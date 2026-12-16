/**
 * Sign-in with GitHub (Auth.js). JWT sessions; our own users table is
 * upserted on sign-in. Scopes are read-only identity: repository access is
 * granted separately, per repository, through the GitHub App.
 *
 * Admin access code: when ENTOLI_ADMIN_CODE is set (at least 16 characters), the
 * sign-in page also takes that code and signs in as the admin account. It is for
 * the owner testing a deployment before GitHub sign-in is set up; leave it unset
 * once GitHub works.
 */
import { createHash, timingSafeEqual } from 'node:crypto';
import NextAuth from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import GitHub from 'next-auth/providers/github';
import { getDb } from '@/db';
import { upsertUser } from './apps';

export const githubConfigured = !!(process.env.AUTH_GITHUB_ID && process.env.AUTH_GITHUB_SECRET);
const ADMIN_CODE = process.env.ENTOLI_ADMIN_CODE ?? '';
export const codeConfigured = ADMIN_CODE.length >= 16;
/** Some way to sign in exists (otherwise, outside production, the local dev user is used). */
export const authConfigured = githubConfigured || codeConfigured;
/** The account the access code signs in as. Never a real GitHub id (those are numbers). */
export const CODE_GITHUB_ID = 'code:admin';

const digest = (s: string) => createHash('sha256').update(s).digest();
export function codeMatches(given: unknown): boolean {
  if (!codeConfigured || typeof given !== 'string' || !given) return false;
  return timingSafeEqual(digest(given), digest(ADMIN_CODE));
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  secret: process.env.AUTH_SECRET ?? (process.env.NODE_ENV === 'production' ? undefined : 'dev-only-insecure-secret-change-me'),
  providers: [
    ...(githubConfigured ? [GitHub({ authorization: { params: { scope: 'read:user user:email' } } })] : []),
    ...(codeConfigured ? [Credentials({
      id: 'code',
      name: 'Access code',
      credentials: { code: { label: 'Access code', type: 'password' } },
      async authorize(c, request) {
        // Guessing is slow and capped: 10 tries per address every 15 minutes, 50 an hour in all.
        const { hit } = await import('./ratelimit');
        const db = await getDb();
        const ip = (request?.headers?.get('x-forwarded-for') ?? '').split(',')[0]!.trim() || 'unknown';
        if (!(await hit(db, `code-signin:${ip}`, 10, 15 * 60_000)).ok || !(await hit(db, 'code-signin:all', 50, 3_600_000)).ok) return null;
        if (!codeMatches(c?.code)) { await new Promise((r) => setTimeout(r, 800)); return null; }
        return { id: CODE_GITHUB_ID, name: 'Admin' };
      },
    })] : []),
  ],
  session: { strategy: 'jwt' },
  pages: { signIn: '/login' },
  callbacks: {
    async jwt({ token, profile, user, account }) {
      if (account?.provider === 'code' && user?.id === CODE_GITHUB_ID) {
        const db = await getDb();
        const login = (process.env.ENTOLI_ADMIN_LOGIN ?? 'admin').trim() || 'admin';
        const u = await upsertUser(db, { githubId: CODE_GITHUB_ID, login, name: 'Admin', email: null, avatarUrl: null });
        token.uid = u.id;
        token.login = u.login;
      } else if (profile && typeof profile.id !== 'undefined') {
        // Kept in the encrypted session cookie, never sent to the browser: lists the person's repositories in the
        // New app dialog. The scope is read-only identity, so it sees public repositories only.
        if (account?.provider === 'github' && account.access_token) token.gh = account.access_token;
        const p = profile as { id: number | string; login?: string; name?: string; email?: string; avatar_url?: string };
        const db = await getDb();
        const u = await upsertUser(db, { githubId: String(p.id), login: p.login ?? String(p.id), name: p.name ?? null, email: p.email ?? null, avatarUrl: p.avatar_url ?? null });
        token.uid = u.id;
        token.login = u.login;
      }
      return token;
    },
    session({ session, token }) {
      (session as { uid?: string }).uid = token.uid as string | undefined;
      (session as { login?: string }).login = token.login as string | undefined;
      return session;
    },
  },
});
