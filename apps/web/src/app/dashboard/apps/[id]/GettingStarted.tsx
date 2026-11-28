'use client';
/**
 * The first-run checklist, as a one-line progress strip once you are under way:
 * the next step is always one click away, the full list one more. Whether it is
 * open is remembered per app in this browser only (a convenience, not data).
 */
import { useEffect, useState } from 'react';

type Step = { id: string; title: string; done: boolean; href: string; hint: string };

export function GettingStarted({ appId, steps }: { appId: string; steps: Step[] }) {
  const done = steps.filter((s) => s.done).length;
  const next = steps.find((s) => !s.done);
  const key = `entoli:checklist:${appId}`;
  const [open, setOpen] = useState(done < 2);
  useEffect(() => {
    try { const v = localStorage.getItem(key); if (v !== null) setOpen(v === '1'); } catch { /* storage blocked: keep the default */ }
  }, [key]);
  const toggle = () => { setOpen((o) => { try { localStorage.setItem(key, o ? '0' : '1'); } catch { /* ignore */ } return !o; }); };
  if (!next) return null;
  const pct = Math.round((done / steps.length) * 100);
  return (
    <section className="card checklist" aria-label="Getting started">
      <div className="checklist-head">
        <div className="meter" style={{ flex: '0 0 72px' }} role="progressbar" aria-valuenow={done} aria-valuemin={0} aria-valuemax={steps.length} aria-label={`${done} of ${steps.length} steps done`}><i style={{ width: `${pct}%` }} /></div>
        <span className="muted" style={{ whiteSpace: 'nowrap' }}>{done} of {steps.length}</span>
        <span className="checklist-next">Next: <a href={next.href}><strong>{next.title}</strong></a></span>
        <button type="button" className="btn ghost small" aria-expanded={open} aria-controls={`${key}-list`} onClick={toggle}>{open ? 'Hide steps' : 'All steps'}</button>
      </div>
      {!open ? <p className="muted" style={{ margin: '6px 0 0', fontSize: 13 }}>{next.hint}</p> : null}
      <ol id={`${key}-list`} hidden={!open} style={{ margin: '10px 0 0', paddingLeft: 20 }}>
        {steps.map((st) => (
          <li key={st.id} style={{ margin: '4px 0' }}>
            <span aria-label={st.done ? 'done' : 'to do'}>{st.done ? '✓' : '○'}</span>{' '}
            {st.done ? <span className="muted">{st.title}</span> : <a href={st.href}>{st.id === next.id ? <strong>{st.title}</strong> : st.title}</a>}
            {st.id === next.id ? <div className="muted" style={{ fontSize: 13 }}>{st.hint}</div> : null}
          </li>
        ))}
      </ol>
    </section>
  );
}
