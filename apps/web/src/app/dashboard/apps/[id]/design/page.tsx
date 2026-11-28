import { CSS } from '@entoli/sdk';
import { describeTokens, themeCss, type DesignTokens } from '@entoli/design';
import { extractDesignAction, resetDesignTweaksAction, sampleDesignAction, tweakDesignAction , applyPresetAction } from '../../../actions';
import { loadApp } from '@/lib/app-page';
import { designAllowed, tokensOf, type Stored } from '@/lib/design';
import { Submit } from '@/components/Submit';
import { Info } from '@/components/Info';
import { PRESETS } from '@/lib/style-presets';

export const metadata = { title: 'Design' };
export const maxDuration = 300;

/** The generated theme, minus the OS-dark media rule: each preview is forced light or dark by its own wrapper. */
function previewCss(t: DesignTokens): string {
  return themeCss(t).split('\n').filter((l) => !l.startsWith('@media')).join('\n').replace(':root[data-theme="dark"] .entoli,.dark .entoli', '.dark .entoli');
}

/** The real Entoli markup (bar, "Do exactly this" card), styled by the real stylesheet and the generated theme. */
function Preview({ tokens, dark }: { tokens: DesignTokens; dark?: boolean }) {
  const c = { ...tokens.colors, ...(dark ? tokens.dark : {}) };
  return (
    <div className={dark ? 'dark' : ''} style={{ background: c.background, color: c.foreground, fontFamily: tokens.fonts.body, padding: 16, borderRadius: 12, border: '1px solid var(--line)' }}>
      <div className="entoli">
        <div className="entoli-bar" role="search">
          <span className="entoli-mark" aria-hidden>{'>'}<span className="entoli-wave"><i /><i /><i /></span></span>
          <input className="entoli-input" placeholder="Ask this app" readOnly aria-label="Preview of the Entoli bar" />
          <Submit type="button" className="entoli-btn primary">Go</Submit>
        </div>
        <div className="entoli-stage">
          <p className="entoli-said">You: <q>change my email to ana@example.com</q></p>
          <div className="entoli-card exact" data-phase="exact">
            <div className="entoli-kicker">Exactly this</div>
            <div className="entoli-title">Change email</div>
            <ul className="entoli-args"><li><span>New email</span><code>ana@example.com</code></li></ul>
            <p className="entoli-why">It reaches outside the app, so it needs a yes to exactly this.</p>
            <div className="entoli-actions"><Submit type="button" className="entoli-btn go">Do exactly this</Submit><Submit type="button" className="entoli-btn">Not that</Submit></div>
          </div>
        </div>
      </div>
    </div>
  );
}

const rows = (t: DesignTokens): [string, string, string, string?][] => [
  ...(Object.entries(t.colors).map(([k, v]) => [`colors.${k}`, k, v, v]) as [string, string, string, string][]),
  ['fonts.body', 'text font', t.fonts.body], ['fonts.display', 'heading font', t.fonts.display], ['fonts.mono', 'code font', t.fonts.mono],
  ['radius', 'corner radius', `${t.radius}px`], ['shadow', 'shadow', t.shadow],
  ...(Object.entries(t.dark ?? {}).map(([k, v]) => [`dark.${k}`, `dark ${k}`, v as string, v as string]) as [string, string, string, string][]),
];

export default async function DesignPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { app } = await loadApp(params);
  const sp = await searchParams;
  const allowed = designAllowed(app);
  const tokens = tokensOf(app.design as Stored | null);
  const stored = app.design as Stored | null;
  return (
    <div className="stack">
      {sp.error ? <p className="notice err">{sp.error}</p> : null}
      <section className="stack" aria-label="Pick a style">
        <h2 style={{ margin: 0 }}>Pick a look <Info>Use your own app&apos;s style (read from your code or the running app), or pick one of these. You can still adjust it in plain words afterwards: “rounder”, “make the accent blue”.</Info></h2>
        <div className="presets">
          {PRESETS.map((p) => (
            <form key={p.id} action={applyPresetAction.bind(null, app.id, p.id)}>
              <Submit className={`preset${stored?.preset === p.id ? ' on' : ''}`} pending="Applying…" aria-pressed={stored?.preset === p.id}>
                <span className="preset-swatch" style={{ background: p.tokens.colors?.background, borderColor: p.tokens.colors?.border, borderRadius: Math.min(p.tokens.radius ?? 12, 18) }}>
                  <span style={{ background: p.tokens.colors?.surface, color: p.tokens.colors?.foreground, borderColor: p.tokens.colors?.border, borderRadius: Math.min(p.tokens.radius ?? 12, 14) }}>Aa <i style={{ background: p.tokens.colors?.accent }} /></span>
                </span>
                <strong>{p.name}</strong><span className="muted">{p.hint}</span>
              </Submit>
            </form>
          ))}
        </div>
      </section>
      {!allowed ? <p className="notice err">The design extractor is part of the L2 plan. <a href={`/dashboard/apps/${app.id}/billing`}>See plans</a></p> : null}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <form action={extractDesignAction.bind(null, app.id)}><Submit className="btn primary" pending="Reading your styles…" disabled={!allowed || !app.repo}>{tokens && !stored?.preset ? 'Read my style again' : 'Use my app\'s own style'}</Submit></form>
        <form action={sampleDesignAction.bind(null, app.id)}><Submit className="btn" pending="Looking…" disabled={!allowed}>Look at the running app</Submit></form>
      </div>

      {tokens ? (
        <>
          <p style={{ margin: 0 }}>{describeTokens(tokens)}</p>
          <style dangerouslySetInnerHTML={{ __html: `${CSS}\n${previewCss(tokens)}` }} />
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(360px,1fr))' }}>
            <div className="stack"><strong>Light</strong><Preview tokens={tokens} /></div>
            {tokens.dark ? <div className="stack"><strong>Dark</strong><Preview tokens={tokens} dark /></div> : null}
          </div>

          <form action={tweakDesignAction.bind(null, app.id)} className="row card">
            <label>Adjust in your own words<input name="instruction" placeholder="rounder · no shadow · make the accent blue · use #2563eb as the accent" maxLength={200} /></label>
            <Submit className="btn primary">Apply</Submit>
          </form>
          {stored?.tweaks.length ? (
            <p className="muted" style={{ margin: 0 }}>Applied: {stored.tweaks.map((t) => `“${t}”`).join(', ')}. <form action={resetDesignTweaksAction.bind(null, app.id)} style={{ display: 'inline' }}><Submit className="btn small ghost">Undo all</Submit></form></p>
          ) : null}

          <table><thead><tr><th>Token</th><th><span className="sr-only">Actions</span></th><th>Value</th><th>Where it came from</th></tr></thead>
            <tbody>{rows(tokens).map(([key, label, value, swatch]) => (
              <tr key={key}><td>{label}</td><td style={{ width: 28 }}>{swatch ? <span style={{ display: 'inline-block', width: 20, height: 20, borderRadius: 4, background: swatch, border: '1px solid var(--line)' }} /> : null}</td>
                <td className="mono">{value}</td><td className="muted">{tokens.sources[key] === 'default' ? <span className="pill">not found: Entoli's own</span> : tokens.sources[key] ?? ''}</td></tr>
            ))}</tbody></table>
          <p className="muted">Once it looks right, the integration uses it: the theme file in your pull request, and the tokens your coding agent can fetch.</p>
        </>
      ) : <div className="empty">No design extracted yet.</div>}
    </div>
  );
}
