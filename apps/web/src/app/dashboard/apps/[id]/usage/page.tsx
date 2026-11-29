import { and, eq, gte, lt, sql } from 'drizzle-orm';
import { creditLedger } from '@/db/schema';
import { loadApp } from '@/lib/app-page';
import { getUsage } from '@/lib/apps';
import { isAdmin } from '@/lib/credits';
import { PLANS, SOFT_LIMIT_SHARE } from '@/lib/plans';
import { requireUser } from '@/lib/session';
import { Info } from '@/components/Info';

export const metadata = { title: 'Usage' };

export default async function UsagePage({ params }: { params: Promise<{ id: string }> }) {
  const { app, db } = await loadApp(params);
  const me = await requireUser();
  const u = await getUsage(db, app.id);
  const plan = PLANS[app.plan];
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  // Tokens this app spent this month (spends are negative rows in the ledger).
  const [spent] = await db.select({ n: sql<number>`coalesce(-sum(${creditLedger.delta}), 0)::int` }).from(creditLedger)
    .where(and(eq(creditLedger.appId, app.id), lt(creditLedger.delta, 0), gte(creditLedger.createdAt, monthStart)));
  const tokens = Number(spent?.n ?? 0);
  const pct = plan.includedText ? Math.min(100, Math.round((u.textIntents / plan.includedText) * 100)) : 0;
  const month = monthStart.toLocaleString('en-US', { month: 'long', timeZone: 'UTC' });
  return (
    <div className="stack">
      <div className="grid">
        <div className="card"><div className="kicker">Tokens · {month}</div><h2 style={{ margin: '6px 0' }}>{tokens.toLocaleString()}</h2><div className="muted">Used by this app. <a href="/dashboard/billing">Your balance</a></div></div>
        {plan.ai ? (
          <div className="card"><div className="kicker">AI answers · {month} <Info label="About AI answers">Requests Entoli&apos;s AI answers in your app (Layer 2 features). What your app understands on the device, and every Layer 1 feature, is free and not counted.</Info></div>
            <h2 style={{ margin: '6px 0' }}>{u.textIntents.toLocaleString()} <span className="muted" style={{ fontSize: 14 }}>/ {plan.includedText.toLocaleString()}</span></h2>
            <div className="meter" role="progressbar" aria-label="Share of this month's AI answers used" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${pct}%` }} /></div>
            {pct >= SOFT_LIMIT_SHARE * 100 ? <p className="notice err" style={{ marginBottom: 0 }}>Past {Math.round(SOFT_LIMIT_SHARE * 100)}% of this month&apos;s AI answers. On-device matching keeps working.</p> : null}
          </div>
        ) : (
          <div className="card"><div className="kicker">AI answers</div><h2 style={{ margin: '6px 0' }}>Free</h2><div className="muted">Layer 1: your app answers on the device.</div></div>
        )}
        <div className="card"><div className="kicker">Voice turns · {month}</div><h2 style={{ margin: '6px 0' }}>{u.voiceTurns.toLocaleString()}</h2><div className="muted">Spoken requests in your app</div></div>
        <div className="card"><div className="kicker">Voice tool (dashboard)</div><h2 style={{ margin: '6px 0' }}>{u.toolTurns} <span className="muted" style={{ fontSize: 14 }}>/ {plan.voiceToolTurns}</span></h2><div className="muted">Commands to Entoli while you build</div></div>
        <div className="card"><div className="kicker">Live voice (dashboard)</div><h2 style={{ margin: '6px 0' }}>{Math.round(u.liveSeconds / 60)} <span className="muted" style={{ fontSize: 14 }}>/ {plan.liveMinutes} min</span></h2><div className="muted">Talking to Entoli while you build</div></div>
        <div className="card"><div className="kicker">Model calls</div><h2 style={{ margin: '6px 0' }}>{u.modelCalls.toLocaleString()}</h2><div className="muted mono">{(u.tokensIn + u.tokensOut).toLocaleString()} model tokens{isAdmin(me) ? ` · $${(u.costMicros / 1e6).toFixed(4)} cost` : ''}</div></div>
      </div>
    </div>
  );
}
