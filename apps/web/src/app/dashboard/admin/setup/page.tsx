import { redirect } from 'next/navigation';
import { Info } from '@/components/Info';
import { isAdmin } from '@/lib/credits';
import { requireUser } from '@/lib/session';
import { readiness, setupChecks, type CheckStatus } from '@/lib/setup-check';

export const metadata = { title: 'Setup' };

const LABEL: Record<CheckStatus, string> = { ok: 'Done', missing: 'To do', warn: 'Check', optional: 'Optional' };

export default async function Setup() {
  const me = await requireUser();
  if (!isAdmin(me)) redirect('/dashboard');
  const checks = setupChecks();
  const r = readiness(checks);
  return (
    <div className="stack">
      <div>
        <span className="kicker">Admin</span>
        <h1>Setup</h1>
        <p className="lead" style={{ margin: 0 }}>
          {r.ready ? 'Ready for real users.' : <>{r.done} of {r.of} done.</>}{' '}
          <Info label="About this checklist">What this deployment has, read from its settings (never their values). Change settings in your host (Vercel: Project → Settings → Environment Variables), then redeploy.</Info>
        </p>
        <div className="meter" role="progressbar" aria-label="Setup" aria-valuenow={r.done} aria-valuemin={0} aria-valuemax={r.of} style={{ marginTop: 10 }}><i style={{ width: `${Math.round((r.done / r.of) * 100)}%` }} /></div>
      </div>
      <ul className="setup-list">
        {checks.map((c) => (
          <li key={c.id} className={`setup-item ${c.status}`}>
            <span className={`pill setup-${c.status}`}>{LABEL[c.status]}</span>
            <div>
              <strong>{c.title}</strong> <Info label={`About ${c.title}`}>{c.unlocks}{c.status === 'optional' ? <><br /><br />{c.next}</> : null}</Info>
              {c.status === 'missing' || c.status === 'warn' ? <p className="muted" style={{ margin: '4px 0 0', fontSize: 14 }}>{c.next}</p> : null}
            </div>
          </li>
        ))}
      </ul>
      <p className="muted" style={{ fontSize: 14 }}>The whole path, in order, is in <code>docs/SETUP.md</code> in the repository; <code>pnpm --filter @entoli/web smoke</code> then tries every key for real.</p>
    </div>
  );
}
