import { getDb } from '@/db';
import { listApps } from '@/lib/apps';
import { PLANS } from '@/lib/plans';
import { requireMember } from '@/lib/session';
import { createAppAction, startProjectAction } from './actions';
import { NewApp } from './NewApp';
import { HomeBar } from './HomeBar';
import { isAdmin, subscribed, tokensEnforced } from '@/lib/credits';
import { Submit } from '@/components/Submit';

export const metadata = { title: 'Apps' };

export default async function Dashboard({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const user = await requireMember();
  const apps = await listApps(await getDb(), user.id);
  return (
    <div className="stack">
      <div><span className="kicker">Dashboard</span><h1>Your apps</h1></div>
      {sp.error ? <p className="notice err">{sp.error}</p> : null}
      {apps.length === 0 ? (
        <div className="empty">No apps yet. Connect one you have, or start one from a sentence.</div>
      ) : (
        <div className="grid apps">
          {apps.map((a) => (
            <a key={a.id} className="card" href={`/dashboard/apps/${a.id}/studio`}>
              <div className="kicker">{PLANS[a.plan].name}</div>
              <h2 className="sub"  style={{ margin: '6px 0' }}>{a.name}</h2>
              <div className="muted mono">{a.origin?.kind === 'blank' ? 'started from empty' : a.origin?.kind === 'rebuild' ? `rebuild of ${a.repo}` : a.repo ? `${a.repo}${a.subdir ? `#${a.subdir}` : ''}` : 'no repository yet'}</div>
              <div style={{ marginTop: 10 }}>
                <span className={`pill ${a.skillStatus === 'published' ? 'ok' : ''}`}>skill: {a.skillStatus}</span>{' '}
                {a.installationId ? <span className="pill ok">repo connected</span> : null}
              </div>
            </a>
          ))}
        </div>
      )}
      <NewApp connect={createAppAction} start={startProjectAction} first={apps.length === 0} />
      <HomeBar apps={apps.map((a) => ({ id: a.id, name: a.name }))} voice={isAdmin(user) || subscribed(user) || !tokensEnforced()} />
    </div>
  );
}
