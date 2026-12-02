import { DocsNav, Page } from '@/components/Page';
import { COSTS, GRANTS, LABELS, tierList, type CostKey } from '@/lib/credits';

export const metadata = { title: 'Pricing' };

export default async function Pricing() {
  const rows = await tierList();
  return (
    <Page>
      <div className="kicker" style={{ marginTop: 24 }}>Pricing</div>
      <h1>Three ways to start</h1>
      <DocsNav at="/pricing" />
      <div className="tiers" style={{ margin: '20px 0' }}>
        {rows.map((t) => (
          <div key={t.id} className={`tier${t.id === 'entoli' ? ' featured' : ''}`}>
            <strong>{t.name}</strong>
            <div><span className="tier-price">{t.price}</span> <span className="muted">{t.per}</span></div>
            <span className="tier-tokens">{t.tokens}</span>
            <ul>{t.points.map((pt) => <li key={pt}>{pt}</li>)}</ul>
            <a className={`btn ${t.id === 'entoli' ? 'primary' : ''}`} href={t.id === 'teams' ? '/dashboard/billing' : '/dashboard'}>{t.id === 'teams' ? 'Talk to us' : 'Subscribe'}</a>
          </div>
        ))}
      </div>
      <h2>What tokens pay for</h2>
      <p>Only what costs money to run. Unused tokens stay yours; more anytime ({GRANTS.pack.toLocaleString('en-US')} tokens per pack).</p>
      <table><thead><tr><th>Action</th><th>Tokens</th></tr></thead><tbody>
        {(Object.keys(COSTS) as CostKey[]).filter((k) => COSTS[k] > 0).map((k) => <tr key={k}><td>{LABELS[k]}</td><td>{COSTS[k]}</td></tr>)}
      </tbody></table>
      <p className="muted">Prices in USD, excluding taxes.</p>
    </Page>
  );
}
