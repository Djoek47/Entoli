import { getDb } from '@/db';
import { billingConfigured } from '@/lib/billing';
import { COSTS, GRANTS, LABELS, balance, isAdmin, ledger, subscribed, tierList, tokensEnforced, type CostKey } from '@/lib/credits';
import { requireUser } from '@/lib/session';
import { Submit } from '@/components/Submit';
import { accountPortalAction, buyPackAction, subscribeAction, teamsAction } from './actions';
import { Dialog } from '@/components/Dialog';

export const metadata = { title: 'Billing' };

const PRICE = Number(process.env.ENTOLI_PRICE_CENTS ?? 4900) / 100;
const PACK = Number(process.env.ENTOLI_PACK_CENTS ?? 2500) / 100;

export default async function Billing({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const db = await getDb();
  const [tokens, rows] = await Promise.all([balance(db, user.id), ledger(db, user.id, 20)]);
  const member = subscribed(user);
  const admin = isAdmin(user);
  return (
    <div className="stack">
      <div><span className="kicker">Account</span><h1>Billing and tokens</h1></div>
      {sp.error ? <p className="notice err" role="alert">{sp.error}</p> : null}
      {sp.checkout === 'success' ? <p className="notice" role="status">Welcome to Entoli. Your tokens arrive as soon as Stripe confirms the payment (a few seconds).</p> : null}
      {sp.checkout === 'pack' ? <p className="notice" role="status">Thank you. The tokens are added as soon as Stripe confirms the payment.</p> : null}

      <section className="card stack" aria-label="Your tokens">
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
          <h2 style={{ margin: 0 }}>{admin ? 'Unlimited' : tokens.toLocaleString()} <span className="muted" style={{ fontSize: 16, fontWeight: 400 }}>tokens</span></h2>
          {member ? <span className="pill ok">{user.tier === 'l2' ? 'Layer 2' : 'Layer 1'}{user.currentPeriodEnd ? ` · renews ${user.currentPeriodEnd.toISOString().slice(0, 10)}` : ''}</span> : admin ? <span className="pill ok">admin</span> : <span className="pill">no subscription</span>}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {member ? <form action={buyPackAction}><Submit className="btn" pending="Opening Stripe…">Add {GRANTS.pack.toLocaleString()} tokens (${PACK})</Submit></form> : null}
          {user.stripeCustomerId ? <form action={accountPortalAction}><Submit className="btn ghost" pending="Opening…">Invoices, card, cancel</Submit></form> : null}
          <Dialog trigger="What uses tokens?" title="What uses tokens" className="btn ghost small">
          <table><thead><tr><th>Action</th><th>Tokens</th></tr></thead><tbody>
            {(Object.keys(COSTS) as CostKey[]).filter((k) => COSTS[k] > 0).map((k) => <tr key={k}><td>{LABELS[k]}</td><td>{COSTS[k]}</td></tr>)}
          </tbody></table>
          <p className="muted" style={{ marginBottom: 0 }}>Looking around, the map, editing by hand and typing to a bar on your own device are free.</p>
          </Dialog>
        </div>
        {!tokensEnforced() ? <p className="muted" style={{ margin: 0, fontSize: 13 }}>Billing is not set up on this deployment, so tokens are recorded but never block anything.</p> : null}
      </section>

      {!member || user.tier !== 'l2' ? <h2 className="sub" style={{ margin: '8px 0 0' }}>{member ? 'Change plan' : 'Plans'}</h2> : null}
      {!member || user.tier !== 'l2' ? (
        <section className="tiers" aria-label="Plans">
          {(await tierList()).map((t) => (
            <div key={t.id} className={`tier${t.id === 'l2' ? ' featured' : ''}${member && user.tier === t.id ? ' current' : ''}`}>
              <strong>{t.name}</strong>
              <div><span className="tier-price">{t.price}</span> <span className="muted">{t.per}</span></div>
              <span className="tier-tokens">{t.tokens}</span>
              <ul>{t.points.map((pt) => <li key={pt}>{pt}</li>)}</ul>
              {member && user.tier === t.id ? <span className="pill ok">your plan</span>
                : t.id === 'teams' ? (
                  <Dialog trigger="Talk to us" title="Teams · We do it for you" className="btn">
                    <form action={teamsAction} className="stack">
                      <label>What should we know?<textarea name="notes" rows={4} placeholder="Your app, your repository, your deadline." /></label>
                      <Submit className="btn primary" pending="Opening Stripe…" disabled={!billingConfigured()}>Request</Submit>
                    </form>
                  </Dialog>
                ) : member ? <form action={accountPortalAction}><Submit className="btn primary" pending="Opening…">Switch to this plan</Submit></form>
                : <form action={subscribeAction.bind(null, t.id)}><Submit className={`btn ${t.id === 'l2' ? 'primary' : ''}`} pending="Opening Stripe…" disabled={!billingConfigured()}>Choose</Submit></form>}
            </div>
          ))}
        </section>
      ) : null}
      {!billingConfigured() && !member ? <p className="muted" style={{ margin: 0 }}>Payments are not set up on this deployment yet.</p> : null}


      {rows.length ? (
        <section className="card stack" aria-label="History">
          <h2 className="sub" style={{ margin: 0 }}>Recent</h2>
          <ul className="ledger">{rows.slice(0, 5).map((r) => <li key={r.id}><span>{r.reason}</span><span className="mono" style={{ color: r.delta > 0 ? 'var(--lime-text)' : undefined }}>{r.delta > 0 ? '+' : ''}{r.delta.toLocaleString('en-US')}</span></li>)}</ul>
          {rows.length > 5 ? (
            <details>
              <summary className="muted">Show all</summary>
              <ul className="ledger">{rows.slice(5).map((r) => <li key={r.id}><span>{r.reason} <span className="muted mono">{r.createdAt.toISOString().slice(0, 10)}</span></span><span className="mono">{r.delta > 0 ? '+' : ''}{r.delta.toLocaleString('en-US')}</span></li>)}</ul>
            </details>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
