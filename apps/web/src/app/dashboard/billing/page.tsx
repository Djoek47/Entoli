import { getDb } from '@/db';
import { billingConfigured } from '@/lib/billing';
import { COSTS, GRANTS, LABELS, balance, hasAccess, isAdmin, ledger, subscribed, tokensEnforced, type CostKey } from '@/lib/credits';
import { requireUser } from '@/lib/session';
import { Submit } from '@/components/Submit';
import { accountPortalAction, buyPackAction, subscribeAction } from './actions';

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

      {!hasAccess(user) ? (
        <section className="card stack paywall" aria-label="Subscribe">
          <h2 style={{ margin: 0 }}>Subscribe to start</h2>
          <p style={{ margin: 0 }}>One subscription: <strong>${PRICE} a month</strong> with <strong>{GRANTS.subscription.toLocaleString()} tokens</strong> every month. Tokens you do not use stay on your account. Cancel any time.</p>
          <ul style={{ margin: 0, paddingLeft: 20 }}>
            <li>Connect your app, or start one from an idea</li>
            <li>Entoli learns your code and interviews you by voice</li>
            <li>Preview the voice menus on a phone, then ship them to your repository</li>
            <li>Use the whole site by voice</li>
          </ul>
          <form action={subscribeAction}><Submit className="btn primary" pending="Opening Stripe…" disabled={!billingConfigured()}>Subscribe with Stripe</Submit></form>
          {!billingConfigured() ? <p className="muted" style={{ margin: 0 }}>Payments are not set up on this deployment yet.</p> : null}
        </section>
      ) : null}

      <section className="card stack" aria-label="Your tokens">
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
          <h2 style={{ margin: 0 }}>{admin ? 'Unlimited' : tokens.toLocaleString()} <span className="muted" style={{ fontSize: 16, fontWeight: 400 }}>tokens</span></h2>
          {member ? <span className="pill ok">subscribed{user.currentPeriodEnd ? ` · renews ${user.currentPeriodEnd.toISOString().slice(0, 10)}` : ''}</span> : admin ? <span className="pill ok">admin</span> : <span className="pill">no subscription</span>}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {member ? <form action={buyPackAction}><Submit className="btn" pending="Opening Stripe…">Add {GRANTS.pack.toLocaleString()} tokens (${PACK})</Submit></form> : null}
          {user.stripeCustomerId ? <form action={accountPortalAction}><Submit className="btn ghost" pending="Opening…">Invoices, card, cancel</Submit></form> : null}
        </div>
        {!tokensEnforced() ? <p className="muted" style={{ margin: 0, fontSize: 13 }}>Billing is not set up on this deployment, so tokens are recorded but never block anything.</p> : null}
      </section>

      <section className="card stack" aria-label="What things cost">
        <h2 className="sub" style={{ margin: 0 }}>What uses tokens</h2>
        <table className="rtable"><thead><tr><th>Action</th><th>Tokens</th></tr></thead><tbody>
          {(Object.keys(COSTS) as CostKey[]).map((k) => <tr key={k}><td>{LABELS[k]}</td><td data-label="Tokens">{COSTS[k]}</td></tr>)}
        </tbody></table>
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>Looking around, the map, editing your skill by hand and typing to the bar on your own device are free.</p>
      </section>

      <section className="card stack" aria-label="History">
        <h2 className="sub" style={{ margin: 0 }}>History</h2>
        {rows.length ? (
          <table className="rtable"><thead><tr><th>When</th><th>What</th><th>Tokens</th></tr></thead><tbody>
            {rows.map((r) => <tr key={r.id}><td className="mono">{r.createdAt.toISOString().slice(0, 16).replace('T', ' ')}</td><td data-label="What">{r.reason}</td><td data-label="Tokens" className="mono" style={{ color: r.delta > 0 ? 'var(--lime-text)' : undefined }}>{r.delta > 0 ? '+' : ''}{r.delta.toLocaleString()}</td></tr>)}
          </tbody></table>
        ) : <div className="empty">Nothing yet.</div>}
      </section>
    </div>
  );
}
