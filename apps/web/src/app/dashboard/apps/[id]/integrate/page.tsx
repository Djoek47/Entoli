import { desc, eq } from 'drizzle-orm';
import { changeStatusAction, openPrAction, startIntegrationAction , mergePrAction } from '../../../actions';
import { integrations } from '@/db/schema';
import { loadApp } from '@/lib/app-page';
import { integrationAllowed, QUESTIONS, type Answers } from '@/lib/integration';
import { Refresh } from '../analyze/Refresh';
import { listAgentEvents } from '@/lib/mcp';
import { Submit } from '@/components/Submit';
import { Dialog } from '@/components/Dialog';
import { Info } from '@/components/Info';

export const metadata = { title: 'Guided integration' };
export const maxDuration = 300;

function Diff({ text }: { text: string }) {
  const lines = text.split('\n').slice(2); // drop the ===/--- header noise jsdiff adds first
  return (
    <pre tabIndex={0} className="block" style={{ margin: 0, fontSize: 12, lineHeight: 1.45 }}>
      {lines.map((l, i) => (
        <div key={i} style={{ background: l.startsWith('+') && !l.startsWith('+++') ? 'color-mix(in srgb, var(--lime) 18%, transparent)' : l.startsWith('-') && !l.startsWith('---') ? 'color-mix(in srgb, var(--warn) 12%, transparent)' : undefined, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{l || ' '}</div>
      ))}
    </pre>
  );
}

export default async function IntegratePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { app, db, skill } = await loadApp(params);
  const sp = await searchParams;
  const blocked = integrationAllowed(app);
  const [latest] = await db.select().from(integrations).where(eq(integrations.appId, app.id)).orderBy(desc(integrations.createdAt)).limit(1);
  const events = await listAgentEvents(db, app.id, 12);
  const busy = latest?.status === 'generating' || latest?.status === 'interview';
  const approved = latest?.changes.filter((c) => c.status === 'approved').length ?? 0;
  // Defaults follow what was already chosen: the last answers, else the app's layer, its mode, the Studio's style.
  const prev = (latest?.answers ?? null) as Partial<Answers> | null;
  const chosen: Record<keyof typeof QUESTIONS, string> = {
    layer: prev?.layer ?? app.level,
    mode: prev?.mode ?? (skill?.mode === 'voice' ? 'voice' : 'text'),
    design: prev?.design ?? (app.design ? 'theirs' : 'entoli'),
    settingsBy: prev?.settingsBy ?? 'admins',
    confirm: prev?.confirm ?? 'contract',
  };
  const SHORT: Record<keyof typeof QUESTIONS, Record<string, string>> = {
    layer: { L1: 'Layer 1', L2: 'Layer 2' }, mode: { text: 'text only', voice: 'voice and text' },
    design: { entoli: "Entoli's look", theirs: app.design ? 'your style' : 'your fonts and colours', generate: 'theme from your CSS' },
    settingsBy: { anyone: 'anyone changes settings', admins: 'admins change settings', nobody: 'settings stay manual' },
    confirm: { contract: 'hold with undo', always: 'always ask' },
  };
  const showInterview = !latest || latest.status === 'failed' || sp.new === '1' || latest.status === 'pr_opened' || latest.status === 'merged';

  return (
    <div className="stack">
      {sp.error ? <p className="notice err">{sp.error}</p> : null}
      {sp.merged ? <p className="notice" role="status">Merged. Entoli's voice menus are in your code base.</p> : null}
      {sp.pr ? <p className="notice">Pull request opened: <a href={sp.pr}>{sp.pr}</a></p> : null}
      <p className="lead" style={{ margin: 0 }}>Pick the features; Entoli prepares each change, and you approve them one by one. <Info label="How integration works">Every change is a diff you approve on its own. Approved changes open as one pull request on {app.repo ?? 'your repository'}, on a branch of its own. Write access to GitHub is asked for only for that pull request.</Info></p>
      {blocked ? <p className="notice err">{blocked} {app.plan === 'developer' ? <a href={`/dashboard/apps/${app.id}/billing`}>See plans</a> : null}</p> : null}
      {!skill ? <div className="empty">No skill yet. <a href={`/dashboard/apps/${app.id}/analyze`}>Analyze the repository</a> first.</div> : null}

      {events.length ? (
        <section className="card stack">
          <h2 className="sub"  style={{ margin: 0 }}>Your coding agent</h2>
          <table><tbody>{events.map((e) => (
            <tr key={e.id}><td className="mono muted" style={{ whiteSpace: 'nowrap' }}>{e.createdAt.toISOString().slice(11, 16)}</td>
              <td><span className={`pill ${e.kind === 'refused' ? 'warn' : ''}`}>{e.kind === 'progress' ? e.status : e.kind === 'submit' ? e.status : 'refused'}</span></td>
              <td>{e.act ? <code>{e.act}</code> : null} {e.note}</td></tr>
          ))}</tbody></table>
          <p className="muted" style={{ margin: 0 }}>Refused means the guardrails stopped it (a file or act it may not touch, or a weaker contract). Nothing is written to your repository: approve the diffs below, then open the pull request.</p>
        </section>
      ) : null}
      {!busy && events[0] && Date.now() - events[0].createdAt.getTime() < 120_000 ? <Refresh everyMs={4000} /> : null}
      {busy ? <><Refresh everyMs={2500} /><p className="notice">Preparing the changes… this can take a minute.</p></> : null}

      {latest && !busy && latest.status !== 'failed' ? (
        <section className="stack">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h2 style={{ margin: 0 }}>Changes</h2>
            <span className="pill">{latest.changes.length} prepared · {approved} approved</span>
            {latest.status === 'pr_opened' && latest.prUrl ? <>
              <a className="btn small ghost" href={latest.prUrl}>See it on GitHub</a>
              <Dialog trigger="Approve and add to my code" title="Add it to your code base?" className="btn small primary">
                <div className="stack">
                  <p style={{ margin: 0 }}>Entoli merges its pull request into your main branch. You can revert it on GitHub like any other change.</p>
                  <form action={mergePrAction.bind(null, app.id, latest.id)}><Submit className="btn primary" pending="Merging…">Yes, merge it</Submit></form>
                </div>
              </Dialog>
            </> : null}
            {latest.status === 'merged' ? <span className="pill ok">in your code base</span> : null}
            <a className="btn small ghost" href={`/api/apps/${app.id}/export`}>Download</a>
          </div>
          {latest.error ? <div className="notice"><strong>Notes</strong><ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>{latest.error.split('\n').map((n, i) => <li key={i}>{n}</li>)}</ul></div> : null}
          {latest.changes.map((c) => (
            <div key={c.id} className="card stack">
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                <div><strong>{c.title}</strong> <code className="muted">{c.file}</code>{c.baseSha === null ? <span className="pill" style={{ marginLeft: 6 }}>new file</span> : null}</div>
                <span className={`pill ${c.status === 'approved' ? 'ok' : c.status === 'rejected' ? 'warn' : ''}`}>{c.status}</span>
              </div>
              {c.summary ? <p className="muted" style={{ margin: 0 }}>{c.summary}</p> : null}
              <Diff text={c.diff} />
              {latest.status !== 'pr_opened' ? (
                <div style={{ display: 'flex', gap: 8 }}>
                  {c.status !== 'approved' ? <form action={changeStatusAction.bind(null, app.id, latest.id, c.id, 'approved')}><Submit className="btn primary small">Approve this change</Submit></form> : null}
                  {c.status !== 'rejected' ? <form action={changeStatusAction.bind(null, app.id, latest.id, c.id, 'rejected')}><Submit className="btn small">Reject</Submit></form> : null}
                  {c.status !== 'pending' ? <form action={changeStatusAction.bind(null, app.id, latest.id, c.id, 'pending')}><Submit className="btn ghost small">Undo</Submit></form> : null}
                </div>
              ) : null}
            </div>
          ))}
          {latest.status !== 'pr_opened' ? (
            <form action={openPrAction.bind(null, app.id, latest.id)} className="row card">
              <p className="muted" style={{ margin: 0 }}>{approved ? `${approved} approved change${approved > 1 ? 's' : ''} will go into one pull request.` : 'Approve at least one change.'} Nothing else is written.</p>
              <Submit className="btn lime" disabled={!approved}>Open pull request</Submit>
            </form>
          ) : <p className="muted"><a href={`/dashboard/apps/${app.id}/integrate?new=1`}>Start a new integration</a></p>}
        </section>
      ) : null}
      {latest?.status === 'failed' ? <p className="notice err">The last attempt failed: {latest.error}</p> : null}

      {showInterview && skill && !blocked && !busy ? (
        <form action={startIntegrationAction.bind(null, app.id)} className="card stack">
          <h2 style={{ margin: 0 }}>Prepare the changes</h2>
          <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
            <legend style={{ fontWeight: 600, marginBottom: 6 }}>Which features should Entoli be able to run?</legend>
            <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(220px,1fr))', gap: 6 }}>
              {skill.acts.map((a) => (
                <label key={a.name} style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 500 }}>
                  <input type="checkbox" name="features" value={a.name} defaultChecked style={{ width: 'auto', minHeight: 0 }} />
                  <span>{a.title ?? a.name} {a.kind === 'setting' ? <span className="pill">setting</span> : null}{a.radius !== 'self' ? <span className="pill warn">{a.radius === 'external' ? 'asks first' : a.radius}</span> : null}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <details className="int-options">
            <summary><strong>Options</strong> <span className="muted">· {(Object.keys(QUESTIONS) as (keyof typeof QUESTIONS)[]).map((k) => SHORT[k][chosen[k]] ?? chosen[k]).join(' · ')}</span></summary>
            <div className="stack" style={{ marginTop: 12 }}>
              {(Object.keys(QUESTIONS) as (keyof typeof QUESTIONS)[]).map((k) => (
                <fieldset key={k} style={{ border: 0, padding: 0, margin: 0 }}>
                  <legend style={{ fontWeight: 600, marginBottom: 6 }}>{QUESTIONS[k].q}</legend>
                  {QUESTIONS[k].options.map(([value, label]) => (
                    <label key={value} style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 400 }}>
                      <input type="radio" name={k} value={value} defaultChecked={chosen[k] === value} style={{ width: 'auto', minHeight: 0 }} /> {k === 'design' && value === 'theirs' && app.design ? 'The style chosen in the Studio' : label}
                    </label>
                  ))}
                </fieldset>
              ))}
            </div>
          </details>
          <div><Submit className="btn primary" pending="Preparing…">Prepare the changes</Submit></div>
        </form>
      ) : null}
    </div>
  );
}
