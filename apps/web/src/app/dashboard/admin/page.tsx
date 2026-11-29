import { desc, sql } from 'drizzle-orm';
import { redirect } from 'next/navigation';
import { getDb } from '@/db';
import { creditLedger, users } from '@/db/schema';
import { isAdmin, subscribed } from '@/lib/credits';
import { requireUser } from '@/lib/session';
import { Submit } from '@/components/Submit';
import { grantTokensAction, setAccessAction } from '../billing/actions';

export const metadata = { title: 'Admin' };

export default async function Admin({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requireUser();
  if (!isAdmin(me)) redirect('/dashboard');
  const sp = await searchParams;
  const db = await getDb();
  const people = await db.select({
    id: users.id, login: users.login, githubId: users.githubId, name: users.name, status: users.subscriptionStatus, createdAt: users.createdAt,
    tokens: sql<number>`coalesce((select sum(${creditLedger.delta}) from ${creditLedger} where ${creditLedger.userId} = ${users.id}), 0)::int`,
  }).from(users).orderBy(desc(users.createdAt)).limit(200);
  return (
    <div className="stack">
      <div className="row-actions" style={{ justifyContent: 'space-between', alignItems: 'end' }}><div><span className="kicker">Admin</span><h1>Accounts</h1></div><a className="btn" href="/dashboard/admin/setup">Setup checklist</a></div>
      {sp.error ? <p className="notice err" role="alert">{sp.error}</p> : null}
      <form action={grantTokensAction} className="card stack" aria-label="Give tokens">
        <h2 className="sub" style={{ margin: 0 }}>Give tokens</h2>
        <div className="row">
          <label>GitHub login<input name="login" required placeholder="octocat" /></label>
          <label>Tokens<input name="amount" type="number" min={1} max={1000000} required defaultValue={5000} /></label>
          <Submit className="btn primary" pending="Giving…">Give</Submit>
        </div>
      </form>
      <table className="rtable"><thead><tr><th>Login</th><th>Access</th><th>Tokens</th><th>Since</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>
        {people.map((p) => { const adm = isAdmin({ login: p.login, githubId: p.githubId }); return (
          <tr key={p.id}>
            <td><strong>{p.login}</strong>{p.name ? <div className="muted">{p.name}</div> : null}</td>
            <td data-label="Access">{adm ? <span className="pill ok">admin</span> : subscribed({ subscriptionStatus: p.status }) ? <span className="pill ok">{p.status}</span> : <span className="pill">{p.status ?? 'none'}</span>}</td>
            <td data-label="Tokens" className="mono">{adm ? '∞' : Number(p.tokens).toLocaleString()}</td>
            <td data-label="Since" className="mono">{p.createdAt.toISOString().slice(0, 10)}</td>
            <td data-label="Access">
              {adm ? null : <form action={setAccessAction.bind(null, p.id, !subscribed({ subscriptionStatus: p.status }))}>
                <Submit className="btn small ghost">{subscribed({ subscriptionStatus: p.status }) ? 'Remove access' : 'Give access'}</Submit>
              </form>}
            </td>
          </tr>
        ); })}
      </tbody></table>
    </div>
  );
}
