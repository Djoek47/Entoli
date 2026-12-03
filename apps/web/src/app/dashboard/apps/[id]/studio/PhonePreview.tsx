'use client';
import { PLAN, planToTry } from '@/lib/plan-try';
/**
 * A phone-sized preview of the voice menus: the real Entoli bar, with your app's skill, inside a phone frame.
 * It is a SIMULATION: your app is not running here, so each feature says what it would do instead of doing it.
 * Try the menus by voice or typing, then say whether each one works for you.
 */
import { mount, type Mounted } from '@entoli/sdk';
import type { Skill } from '@entoli/sdk/skill';
import { useEffect, useRef, useState, useTransition } from 'react';
import { feedbackAction } from './actions';

type Verdicts = Record<string, 'good' | 'fix'>;

export function PhonePreview({ appId, skill, appUrl, verdicts: initial, wanted }: { appId: string; skill: Skill; appUrl: string | null; verdicts: Verdicts; wanted: string[] }) {
  const host = useRef<HTMLDivElement>(null);
  const [verdicts, setVerdicts] = useState<Verdicts>(initial);
  const [tried, setTried] = useState<string[]>([]);
  const [pending, start] = useTransition();
  const [mode, setMode] = useState<'menus' | 'app'>('menus');

  useEffect(() => {
    if (mode !== 'menus' || !host.current) return;
    const el = host.current;
    let m: Mounted | null = null;
    try {
      m = mount({ el, skill: { ...skill, mode: skill.mode === 'max' ? 'max' : 'voice' }, fonts: false, global: false });
      for (const a of skill.acts) {
        m.register(a.name, {}, async () => { setTried((t) => (t.includes(a.name) ? t : [...t, a.name])); return a.name; }, {
          ...(a.undo ? { undo: () => {} } : {}),
          describe: () => a.title ?? a.name,
          say: () => `In your app, this would ${(a.description ?? a.title ?? a.name).replace(/^[A-Z]/, (c) => c.toLowerCase()).replace(/\.$/, '')}. This is a preview.`,
        });
      }
    } catch { /* an invalid skill shows nothing; the Skill tab says why */ }
    return () => { m?.unmount?.(); el.replaceChildren(); };
  }, [skill, mode]);

  const judge = (act: string, verdict: 'good' | 'fix') => start(async () => { await feedbackAction(appId, act, verdict); setVerdicts((v) => ({ ...v, [act]: verdict })); });
  const exposed = skill.acts.filter((a) => a.layer !== 'off');
  const plan = planToTry(skill);

  return (
    <div className="preview-grid">
      <div>
        <div className="phone" aria-label="Phone preview">
          <div className="phone-notch" aria-hidden="true" />
          <div className="phone-banner" role="note">Preview · simulation</div>
          {mode === 'app' && appUrl ? <iframe title="Your app in the sandbox" src={appUrl} className="phone-screen" /> : (
            <div className="phone-screen phone-sim">
              <div className="phone-app">
                <strong>{skill.app.name}</strong>
                <p className="muted" style={{ fontSize: 13 }}>Try: “{plan ?? exposed[0]?.phrases[0] ?? 'help'}”</p>
              </div>
              <div ref={host} className="phone-bar" />
            </div>
          )}
        </div>
        {appUrl ? (
          <div style={{ display: 'flex', gap: 6, justifyContent: 'center', marginTop: 8 }}>
            <button type="button" className={`btn small ${mode === 'menus' ? 'primary' : ''}`} onClick={() => setMode('menus')}>Menus</button>
            <button type="button" className={`btn small ${mode === 'app' ? 'primary' : ''}`} onClick={() => setMode('app')}>My app in the sandbox</button>
          </div>
        ) : null}
      </div>
      <div className="stack">
        <p className="lead">Try a menu on the phone, then mark it.</p>
        <ul className="feedback-list">
          {exposed.map((a) => (
            <li key={a.name} className={wanted.includes(a.name) ? 'wanted' : ''}>
              <div><strong>{a.title ?? a.name}</strong>{tried.includes(a.name) ? <span className="pill ok" style={{ marginLeft: 6 }}>tried</span> : null}</div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className={`btn small ${verdicts[a.name] === 'good' ? 'primary' : ''}`} aria-pressed={verdicts[a.name] === 'good'} disabled={pending} onClick={() => judge(a.name, 'good')}>Works</button>
                <button type="button" className={`btn small ${verdicts[a.name] === 'fix' ? 'danger' : ''}`} aria-pressed={verdicts[a.name] === 'fix'} disabled={pending} onClick={() => judge(a.name, 'fix')}>Needs a fix</button>
              </div>
            </li>
          ))}
          {plan ? (
            <li className={wanted.includes(PLAN) ? 'wanted' : ''}>
              <div><strong>A plan</strong> <span className="muted" style={{ fontSize: 13 }}>“{plan}”</span></div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className={`btn small ${verdicts[PLAN] === 'good' ? 'primary' : ''}`} aria-pressed={verdicts[PLAN] === 'good'} disabled={pending} onClick={() => judge(PLAN, 'good')}>Works</button>
                <button type="button" className={`btn small ${verdicts[PLAN] === 'fix' ? 'danger' : ''}`} aria-pressed={verdicts[PLAN] === 'fix'} disabled={pending} onClick={() => judge(PLAN, 'fix')}>Needs a fix</button>
              </div>
            </li>
          ) : null}
        </ul>
      </div>
    </div>
  );
}
