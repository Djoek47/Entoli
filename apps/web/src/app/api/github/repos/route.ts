// GET /api/github/repos — the signed-in person's GitHub repositories, newest first, for the New app dialog.
// Uses the token GitHub gave at sign-in (read-only identity scope: public repositories); nothing is stored.
import { NextResponse, type NextRequest } from 'next/server';
import { getToken } from 'next-auth/jwt';

export const dynamic = 'force-dynamic';

export type RepoItem = { fullName: string; description: string | null; private: boolean; pushedAt: string | null };

export async function GET(req: NextRequest) {
  const secret = process.env.AUTH_SECRET ?? (process.env.NODE_ENV === 'production' ? undefined : 'dev-only-insecure-secret-change-me');
  const t = await getToken({ req, secret, secureCookie: req.nextUrl.protocol === 'https:' }).catch(() => null);
  const gh = typeof t?.gh === 'string' ? t.gh : null;
  if (!t) return NextResponse.json({ error: 'sign in first' }, { status: 401 });
  if (!gh) return NextResponse.json({ repos: [], reason: 'sign in with GitHub again to list your repositories' });
  const res = await fetch('https://api.github.com/user/repos?per_page=100&sort=pushed&affiliation=owner,collaborator,organization_member', {
    headers: { authorization: `Bearer ${gh}`, accept: 'application/vnd.github+json', 'user-agent': 'entoli' },
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  if (!res) return NextResponse.json({ repos: [], reason: 'GitHub did not answer' });
  if (res.status === 401) return NextResponse.json({ repos: [], reason: 'sign in with GitHub again to list your repositories' });
  if (!res.ok) return NextResponse.json({ repos: [], reason: 'GitHub did not answer' });
  const list = (await res.json()) as { full_name: string; description: string | null; private: boolean; pushed_at: string | null; archived?: boolean }[];
  const repos: RepoItem[] = list.filter((r) => !r.archived).map((r) => ({ fullName: r.full_name, description: r.description, private: r.private, pushedAt: r.pushed_at }));
  return NextResponse.json({ repos }, { headers: { 'cache-control': 'private, max-age=60' } });
}
