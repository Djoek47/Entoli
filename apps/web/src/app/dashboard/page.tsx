import { getDb } from '@/db';
import { listApps } from '@/lib/apps';
import { requireMember } from '@/lib/session';
import { createAppAction, startProjectAction } from './actions';
import { NewApp } from './NewApp';
import { Dialog } from '@/components/Dialog';
import { TourButton } from '@/components/Tour';
import { layer2Allowed } from '@/lib/credits';
import { summaries } from '@/lib/app-summary';
import { AppGrid } from './AppGrid';

export const metadata = { title: 'Apps' };

export default async function Dashboard({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const user = await requireMember();
  const db = await getDb();
  const apps = await listApps(db, user.id);
  const sum = await summaries(db, apps);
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
        <AppGrid apps={apps.map((a) => ({
          id: a.id, name: a.name, level: a.level,
          source: a.origin?.kind === 'blank' ? 'from an idea' : a.origin?.kind === 'rebuild' ? `rebuild of ${a.repo ?? 'an app'}` : a.repo ?? 'no repository',
          percent: sum[a.id]?.percent ?? 0, next: sum[a.id]?.next ?? null, category: sum[a.id]?.category ?? null,
        }))} />
      )}
    </div>
  );
}
