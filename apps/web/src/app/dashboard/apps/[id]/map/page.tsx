import type { MapNode } from '@entoli/sdk/skill';
import { acceptProposalFormAction, proposeFormAction, setActLayerAction, setActRolesAction, setRepoAction, undoProposalFormAction } from '../../../actions';
import { proposalOf } from '@/lib/proposal';
import { actLayer } from '@entoli/sdk/skill';
import { PLANS } from '@/lib/plans';
import { loadApp } from '@/lib/app-page';
import { githubAppConfigured, installUrl } from '@/lib/github';
import { Submit } from '@/components/Submit';
import { AutoSelect } from '@/components/AutoSelect';
import { Dialog } from '@/components/Dialog';
import { Info } from '@/components/Info';

export const metadata = { title: 'Map' };

function Tree({ nodes, parent, acts }: { nodes: MapNode[]; parent: string | undefined; acts: Set<string> }) {
  const kids = nodes.filter((n) => n.parent === parent);
  if (!kids.length) return null;
  return (
    <ul className="tree">
      {kids.map((n) => (
        <li key={n.id}>
          <span className="node"><span className="pill">{n.kind}</span> <strong>{n.title}</strong>
            {n.path ? <code className="muted">{n.path}</code> : null}
            {n.act ? <code className={acts.has(n.act) ? '' : 'muted'}>→ {n.act}</code> : null}
          </span>
          <Tree nodes={nodes} parent={n.id} acts={acts} />
        </li>
      ))}
    </ul>
  );
}

export default async function MapPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { app, skill } = await loadApp(params);
  const sp = await searchParams;
  const install = installUrl(app.id);
  const prop = proposalOf(app);
  const canPropose = PLANS[app.plan].integration;
  const rec = new Map(((prop?.items ?? []) as { act: string; recommend: string; reason: string; change: boolean }[]).map((r) => [r.act, r]));
  const contract = (a: NonNullable<typeof skill>['acts'][number]) => [a.undo ? 'can be undone' : 'cannot be undone', a.radius === 'other-person' ? 'affects others' : a.radius === 'external' ? 'reaches outside the app' : '', a.kind === 'setting' ? 'a setting' : '', a.exact ? 'shows exactly what will run' : ''].filter(Boolean).join(' · ');
  return (
    <div className="stack">
      {sp.connected ? <p className="notice">Repository connected, read-only.</p> : null}
      {sp.error ? <p className="notice err" role="alert">{sp.error === 'install-repo' ? 'The GitHub App cannot see this repository yet.' : sp.error}</p> : null}

      <div className="repo-line">
        <span className="muted">Repository</span>
        <strong className="mono">{app.repo ? `${app.repo}${app.subdir ? `#${app.subdir}` : ''}` : 'none yet'}</strong>
        <Dialog trigger={app.repo ? 'Change' : 'Connect'} title="Repository" className="btn small ghost">
          <form action={setRepoAction.bind(null, app.id)} className="stack">
            <label>owner/name, or owner/name#folder<input name="repo" defaultValue={app.repo ? `${app.repo}${app.subdir ? `#${app.subdir}` : ''}` : ''} required spellCheck={false} /></label>
            <div className="row-actions"><Submit className="btn primary" pending="Saving…">Save</Submit>
              {githubAppConfigured() && install ? <a className="btn lime" href={install}>{app.installationId ? 'GitHub access' : 'Private repo? Connect GitHub'}</a> : null}</div>
          </form>
        </Dialog>
      </div>

      {skill?.acts.length ? (
        <section className="stack">
          <div className="page-head">
            <h2 style={{ margin: 0 }}>Features <span className="muted" style={{ fontWeight: 400 }}>{skill.acts.length}</span>
              <Info label="Who answers each feature"><strong>AI answers</strong>: Entoli&apos;s AI understands sentences and acts (the default on Layers 2 and 3). <strong>On the device</strong>: the device matches what people say, no AI (the default on Layer 1). <strong>Off</strong>: not connected (keep sensitive things manual).</Info>
            </h2>
            <div className="row-actions">
              {prop?.applied ? <form action={undoProposalFormAction.bind(null, app.id)}><Submit className="btn small ghost">Undo suggestions</Submit></form> : null}
              {prop && !prop.applied && (prop.items as { change: boolean }[]).some((i) => i.change) ? <form action={acceptProposalFormAction.bind(null, app.id)}><Submit className="btn small primary" pending="Applying…">Apply suggestions</Submit></form> : null}
              <form action={proposeFormAction.bind(null, app.id)}><Submit className="btn small" pending="Thinking…" disabled={!canPropose}>{prop ? 'Suggest again' : 'Suggest layers'}</Submit></form>
            </div>
          </div>
          <ul className="feature-list">
            {skill.acts.map((a) => {
              const r = rec.get(a.name);
              return (
                <li key={a.name}>
                  <div className="feature-main">
                    <strong>{a.title ?? a.name}</strong>
                    <Info label={`Details for ${a.title ?? a.name}`}>
                      <span className="mono">{a.name}</span><br />
                      Says: {a.phrases.slice(0, 4).map((p) => `“${p}”`).join(', ')}<br />
                      {Object.keys(a.slots ?? {}).length ? <>Asks for: {Object.entries(a.slots ?? {}).map(([k, s2]) => `${k} (${s2.type})`).join(', ')}<br /></> : null}
                      {contract(a)}
                    </Info>
                    {r && r.change ? <span className="pill" title={r.reason}>suggest {r.recommend === 'off' ? 'off' : r.recommend === 'L2' ? 'AI' : 'device'}</span> : null}
                  </div>
                  {a.roles ? <span className="pill" title="Who may ask · whose yes">{a.roles.ask ? `${a.roles.ask.join(', ')} only` : ''}{a.roles.ask && a.roles.approve ? ' · ' : ''}{a.roles.approve ? `yes: ${a.roles.approve.join(', ')}` : ''}</span> : null}
                  <Dialog trigger="Who" title={`Who: ${a.title ?? a.name}`} className="btn ghost small">
                    <form action={setActRolesAction.bind(null, app.id, a.name)} className="stack">
                      <label>Who may ask for it<input name="ask" defaultValue={a.roles?.ask?.join(', ') ?? ''} placeholder="everyone (or: parent, admin)" /></label>
                      <label>Whose yes it needs<input name="approve" defaultValue={a.roles?.approve?.join(', ') ?? ''} placeholder="no one (or: parent)" /></label>
                      <p className="muted" style={{ margin: 0, fontSize: 13 }}>Use your app&apos;s own role names. A request from anyone else waits on the Approvals page for one of them.</p>
                      <div><Submit className="btn primary" pending="Saving…">Save</Submit></div>
                    </form>
                  </Dialog>
                  <form key={`${a.name}-${actLayer(skill, a)}`} action={setActLayerAction.bind(null, app.id, a.name)} className="feature-layer">
                    <AutoSelect name="layer" defaultValue={actLayer(skill, a)} label={`Layer for ${a.name}`} options={[
                      { value: 'L2', label: 'AI answers', disabled: !PLANS[app.plan].ai },
                      { value: 'L1', label: 'On the device' },
                      { value: 'off', label: 'Off' },
                    ]} />
                  </form>
                </li>
              );
            })}
          </ul>
        </section>
      ) : (
        <div className="empty">No features yet. <a href={`/dashboard/apps/${app.id}/studio`}>Read your app</a> first.</div>
      )}

      {skill?.map.length ? (
        <details className="card">
          <summary><strong>Screens and controls</strong> <span className="muted">{skill.map.length}</span></summary>
          <Tree nodes={skill.map} parent={undefined} acts={new Set(skill.acts.map((a) => a.name))} />
        </details>
      ) : null}
    </div>
  );
}
