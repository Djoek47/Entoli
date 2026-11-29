import { runTestAction, setPreviewAction } from '../../../actions';
import { loadApp } from '@/lib/app-page';
import { listRuns, type StoredReport } from '@/lib/test-runs';
import { Submit } from '@/components/Submit';
import { Info } from '@/components/Info';

export const metadata = { title: 'Test' };
export const maxDuration = 300;

export default async function TestPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { app, db, skill } = await loadApp(params);
  const sp = await searchParams;
  const runs = await listRuns(db, app.id);
  return (
    <div className="stack">
      {sp.error ? <p className="notice err">{sp.error}</p> : null}
      <p className="lead" style={{ margin: 0 }}>A real browser walks your running app, screen by screen. <Info label="How the walk works">Every screen must load without errors, and every mapped control must be found where the skill says it is. Coverage is verified ÷ checkable; screens with route parameters and controls without a selector are listed, not counted.</Info></p>
      <form action={setPreviewAction.bind(null, app.id)} className="row card">
        <label>Preview URL<input name="url" type="url" defaultValue={app.previewUrl ?? ''} placeholder="https://my-app-git-main.vercel.app" /></label>
        <Submit className="btn">Save</Submit>
      </form>
      <form action={runTestAction.bind(null, app.id)}>
        <Submit className="btn primary" pending="Walking…" disabled={!app.previewUrl || !skill}>Run the walk now</Submit>
      </form>
      {runs.length === 0 ? <div className="empty">No runs yet.</div> : runs.map((run) => {
        const r = run.report as StoredReport;
        return (
          <section key={run.id} className="card stack">
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <strong style={{ fontFamily: 'var(--display)', fontSize: 28 }}>{run.coverage}%</strong>
              <span className={`pill ${r.broken.length ? 'warn' : 'ok'}`}>{r.broken.length ? `${r.broken.length} broken` : 'nothing broken'}</span>
              <span className="muted mono">{r.verified}/{r.checked} verified · {r.unchecked.length} not checkable · {r.source} · {run.createdAt.toISOString().slice(0, 16).replace('T', ' ')} UTC</span>
            </div>
            <div className="meter"><i style={{ width: `${run.coverage}%` }} /></div>
            <div className="muted mono">{run.url}</div>
            {r.broken.length ? (
              <table><thead><tr><th>Broken</th><th>Kind</th><th>Why</th></tr></thead>
                <tbody>{r.broken.map((b) => <tr key={b.id}><td>{b.title}</td><td><span className="pill">{b.kind}</span></td><td className="mono">{b.reason}</td></tr>)}</tbody></table>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
