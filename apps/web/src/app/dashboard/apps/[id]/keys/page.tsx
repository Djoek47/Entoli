import { revokeKeyAction, revokeMcpTokenAction, setOriginsAction } from '../../../actions';
import { McpConnect } from './McpConnect';
import { listMcpTokens } from '@/lib/mcp';
import { PLANS } from '@/lib/plans';
import { loadApp } from '@/lib/app-page';
import { listKeys } from '@/lib/apps';
import { NewKey } from './NewKey';
import { Submit } from '@/components/Submit';
import { Info } from '@/components/Info';

export const metadata = { title: 'Keys' };

export default async function KeysPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { app, db, user } = await loadApp(params);
  const sp = await searchParams;
  const keys = await listKeys(db, user.id, app.id);
  const tokens = await listMcpTokens(db, user.id, app.id);
  return (
    <div className="stack">
      <section className="card stack" aria-label="App keys">
        <h2 className="sub" style={{ margin: 0 }}>App key <Info label="About the app key">It goes in your front end: <code>mount({'{'} el, skill, key {'}'})</code>. It can only spend this app&apos;s intents; it cannot read or change anything here. Only a hash is stored.</Info></h2>
        {keys.length === 0 ? <p className="muted" style={{ margin: 0 }}>No keys yet.</p> : (
          <table><thead><tr><th>Label</th><th>Key</th><th>Created</th><th>Last used</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>{keys.map((k) => (
              <tr key={k.id}><td>{k.label}</td><td className="mono">{k.prefix}…</td><td>{k.createdAt.toISOString().slice(0, 10)}</td><td>{k.lastUsedAt ? k.lastUsedAt.toISOString().slice(0, 16).replace('T', ' ') : '—'}</td>
                <td>{k.revokedAt ? <span className="pill warn">revoked</span> : <form action={revokeKeyAction.bind(null, app.id, k.id)}><Submit className="btn small danger">Revoke</Submit></form>}</td></tr>
            ))}</tbody></table>
        )}
        <NewKey appId={app.id} />
      </section>
      {sp.error ? <p className="notice err">{sp.error}</p> : null}
      <form action={setOriginsAction.bind(null, app.id)} className="card stack">
        <h2 className="sub" style={{ margin: 0 }}>Allowed sites <Info label="About allowed sites">The key is public: it ships in your front end. List the sites allowed to use it, like <code>https://app.example.com</code> or <code>*.vercel.app</code>. Empty allows any site.</Info></h2>
        <label>Sites<input name="origins" defaultValue={app.allowedOrigins.join(' ')} placeholder="https://app.example.com *.vercel.app" /></label>
        <div><Submit className="btn" pending="Saving…">Save</Submit></div>
      </form>
      <McpConnect appId={app.id} allowed={PLANS[app.plan].integration} />
      {tokens.length ? (
        <table><thead><tr><th>Agent token</th><th>Token</th><th>Created</th><th>Last used</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{tokens.map((k) => (
            <tr key={k.id}><td>{k.label}</td><td className="mono">{k.prefix}…</td><td>{k.createdAt.toISOString().slice(0, 10)}</td><td>{k.lastUsedAt ? k.lastUsedAt.toISOString().slice(0, 16).replace('T', ' ') : '—'}</td>
              <td>{k.revokedAt ? <span className="pill warn">revoked</span> : <form action={revokeMcpTokenAction.bind(null, app.id, k.id)}><Submit className="btn small danger">Revoke</Submit></form>}</td></tr>
          ))}</tbody></table>
      ) : null}
    </div>
  );
}
