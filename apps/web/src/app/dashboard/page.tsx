import { getDb } from '@/db';
import { listApps } from '@/lib/apps';
import { requireMember } from '@/lib/session';
import { createAppAction, startProjectAction } from './actions';
import { NewApp } from './NewApp';
import { Dialog } from '@/components/Dialog';
import { TourButton } from '@/components/Tour';
import { layer2Allowed } from '@/lib/credits';
import { Submit } from '@/components/Submit';

export const metadata = { title: 'Apps' };

export default async function Dashboard({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const user = await requireMember();
  const apps = await listApps(await getDb(), user.id);
  return (
    <div className="stack">
      <div className="page-head">
        <h1 style={{ margin: 0 }}>Your apps</h1>
        <div className="row-actions"><TourButton tour="app" className="btn ghost small">Show me around</TourButton>
        <Dialog trigger="+ New app" title="New app" className="btn primary" open={apps.length === 0 || sp.new === '1'}>
          <NewApp connect={createAppAction} start={startProjectAction} first={apps.length === 0} allowL2={layer2Allowed(user)} />
        </Dialog></div>
      </div>
      {sp.error ? <p className="notice err" role="alert">{sp.error}</p> : null}
      {apps.length === 0 ? (
        <div className="empty">No apps yet.</div>
      ) : (
        <div className="grid apps">
          {apps.map((a) => (
            <a key={a.id} className="card app-card" href={`/dashboard/apps/${a.id}/studio`}>
              <strong className="app-name">{a.name}</strong>
              <span className="muted mono app-meta">{a.origin?.kind === 'blank' ? 'from an idea' : a.origin?.kind === 'rebuild' ? 'rebuild' : a.repo ?? 'no repository'}</span>
              <span className="pill">{a.level === 'L2' ? 'Layer 2' : 'Layer 1'}</span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
