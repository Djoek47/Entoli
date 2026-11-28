import { runChecksAction, startSandboxAction, stopSandboxAction } from '../../../actions';
import { loadApp } from '@/lib/app-page';
import { PLANS } from '@/lib/plans';
import { latestSandbox, type Checks } from '@/lib/sandbox-boot';
import { isProject } from '@/lib/project';
import { explainFailure } from '@/lib/sandbox-hints';
import { Info } from '@/components/Info';
import { Frame } from './Frame';
import { Refresh } from '../analyze/Refresh';
import { Submit } from '@/components/Submit';

export const metadata = { title: 'Test sandbox' };
export const maxDuration = 300;

const ICON: Record<string, string> = { ok: '✓', ran: '✓', 'not-understood': '✗', 'wrong-act': '✗', failed: '✗', skipped: '·' };
const WORDS: Record<string, string> = { ok: 'understood', ran: 'ran, then undone', 'not-understood': 'not understood', 'wrong-act': 'wrong act', failed: 'failed', skipped: 'not checked' };

export default async function SandboxPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { app, db, skill } = await loadApp(params);
  const sp = await searchParams;
  const allowed = PLANS[app.plan].integration;
  const [sbx] = await latestSandbox(db, app.id);
  const booting = sbx?.status === 'booting';
  const ready = sbx?.status === 'ready' && sbx.url;
  const checks = (sbx?.results ?? null) as Checks | null;
  const screens = (skill?.map ?? []).filter((n) => n.kind === 'screen' && n.path && !n.path.includes(':') && !n.path.includes('*')).slice(0, 4);
  const pending = sbx?.applied?.filter((a) => a.status === 'pending').length ?? 0;
  const hint = sbx?.status === 'failed' ? explainFailure(sbx.error) : null;
  const state = !sbx || sbx.status === 'stopped' ? 'off' : sbx.status;
  return (
    <div className="stack">
      {sp.error ? (() => { const h = explainFailure(sp.error); return <p className="notice err" role="alert">{h && h.what !== 'The sandbox failed.' ? <><strong>{h.what}</strong> {h.fix}</> : sp.error.split('\n')[0]}</p>; })() : null}
      {!allowed ? <p className="notice err">The sandbox is for members. <a href="/dashboard/billing">Billing</a></p> : null}

      <section className={`sbx-head ${state}`} aria-live="polite">
        <span className="sbx-dot" aria-hidden="true" />
        <div className="sbx-state">
          <strong>{state === 'off' ? 'Not running' : state === 'booting' ? 'Starting your app…' : state === 'ready' ? 'Running' : 'It did not start'}</strong>
          <span className="muted">{state === 'booting' ? sbx?.log.at(-1) : state === 'ready' ? `With Entoli${pending ? ` · ${pending} change${pending > 1 ? 's' : ''} waiting for your yes` : ''}` : state === 'failed' ? hint?.what : 'Your app, isolated, with the Entoli layer.'}</span>
        </div>
        <div className="row-actions">
          {ready ? <form action={runChecksAction.bind(null, app.id, sbx.id)}><Submit className="btn primary" pending="Trying every feature…">Test the menus</Submit></form> : null}
          <form action={startSandboxAction.bind(null, app.id)}><Submit className={`btn ${ready ? 'ghost' : 'primary'}`} pending="Starting…" disabled={!allowed || (!app.repo && !isProject(app)) || booting}>{booting ? 'Starting…' : ready ? 'Restart' : 'Start'}</Submit></form>
          {ready ? <form action={stopSandboxAction.bind(null, app.id, sbx.id)}><Submit className="btn ghost" pending="Stopping…">Stop</Submit></form> : null}
          <Info>A disposable copy of your app runs here with the Entoli layer, including changes still waiting for your yes, so you judge them before they reach your code. No secrets are copied in.</Info>
        </div>
      </section>
      {booting ? <Refresh everyMs={2500} /> : null}
      {hint ? <p className="notice err" role="alert"><strong>{hint.what}</strong> {hint.fix}</p> : null}

      {checks ? (
        <section className="sbx-results" aria-label="Test results">
          <div className="stat"><span className="big-num">{checks.walk ? `${checks.walk.coverage}%` : '–'}</span><span className="muted">screens reached</span></div>
          <div className="stat"><span className="big-num">{checks.hasBar ? `${checks.summary.good}/${checks.summary.checked}` : '–'}</span><span className="muted">menus understood</span></div>
          {!checks.hasBar ? <p className="muted" style={{ margin: 0 }}>{skill?.acts.length ? 'No Entoli bar in the app yet: integrate first, then restart.' : 'No features to try yet: tell Entoli about your app in the Studio first.'}</p> : null}
          {checks.phrases.some((p) => !['ok', 'ran', 'skipped'].includes(p.status)) ? (
            <details>
              <summary>{checks.phrases.filter((p) => !['ok', 'ran', 'skipped'].includes(p.status)).length} to fix</summary>
              <ul className="feature-list" style={{ marginTop: 8 }}>
                {checks.phrases.filter((p) => !['ok', 'ran', 'skipped'].includes(p.status)).map((p) => <li key={p.act}><span><strong>{p.title}</strong> <span className="muted">“{p.phrase}”</span></span><span className="pill warn">{WORDS[p.status]}</span></li>)}
              </ul>
            </details>
          ) : checks.hasBar ? <span className="pill ok">every menu understood</span> : null}
        </section>
      ) : null}

      {ready ? <Frame url={sbx.url!} screens={(screens.length ? screens : [{ id: 'home', title: 'Home', path: '/' }]).map((n) => ({ id: n.id, title: n.title, path: n.path ?? '/' }))} /> : null}

      {sbx ? (
        <details className="card">
          <summary className="muted">Details</summary>
          <pre tabIndex={0} className="block" style={{ margin: '8px 0 0', whiteSpace: 'pre-wrap' }}>{sbx.log.map((l) => `› ${l}`).join('\n')}</pre>
          {sbx.error ? <pre tabIndex={0} className="block" style={{ whiteSpace: 'pre-wrap' }}>{sbx.error}</pre> : null}
          {sbx.applied?.length ? <p className="muted">Applied: {sbx.applied.map((a) => `${a.file}${a.status === 'pending' ? ' (waiting)' : ''}`).join(', ')}</p> : null}
        </details>
      ) : null}
    </div>
  );
}
