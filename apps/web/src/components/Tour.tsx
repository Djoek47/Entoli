'use client';
/**
 * Entoli's guided tour, spoken. It navigates by itself between pages, spotlights what it talks about, and moves on
 * when it has finished speaking. Next / Back / Stop by click, keyboard (→ ← Esc) or voice ("next", "stop the tour").
 * The tour survives page changes (sessionStorage); nothing is stored anywhere else.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { pickVoice } from '@entoli/sdk';
import { stopsOf, TOUR_KEY, type TourState } from '@/lib/tour';

const read = (): TourState | null => { try { const v = sessionStorage.getItem(TOUR_KEY); return v ? JSON.parse(v) as TourState : null; } catch { return null; } };
const write = (s: TourState | null) => { try { if (s) sessionStorage.setItem(TOUR_KEY, JSON.stringify(s)); else sessionStorage.removeItem(TOUR_KEY); } catch { /* private mode: the tour still runs on this page */ } };

let natural: boolean | null = null; // does the server have a natural voice for this person? learned on first use

/** Speak in English: a natural server voice for members when there is one, else the browser's best English voice. */
function speak(text: string, onEnd: () => void): () => void {
  let done = false, cancelled = false;
  let audio: HTMLAudioElement | null = null;
  let stopBrowser: () => void = () => {};
  const finish = () => { if (!done && !cancelled) { done = true; onEnd(); } };
  const browser = () => { if (!cancelled) stopBrowser = speakInBrowser(text, finish); };
  if (natural === false) browser();
  else {
    fetch('/api/voice/speak', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text }) })
      .then(async (r) => {
        if (cancelled) return;
        if (r.status !== 200) { natural = false; browser(); return; }
        natural = true;
        audio = new Audio(URL.createObjectURL(await r.blob()));
        audio.onended = finish;
        audio.onerror = () => browser();
        await audio.play().catch(() => browser());
      })
      .catch(() => { natural = false; browser(); });
  }
  return () => { cancelled = true; audio?.pause(); stopBrowser(); };
}

function speakInBrowser(text: string, onEnd: () => void): () => void {
  const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
  if (!synth || typeof SpeechSynthesisUtterance === 'undefined') { const t = setTimeout(onEnd, Math.max(3500, text.length * 55)); return () => clearTimeout(t); }
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  // Always English, whatever the computer's language, with the most natural English voice installed.
  u.lang = 'en-US';
  const v = pickVoice(synth, 'en-US');
  if (v) u.voice = v as SpeechSynthesisVoice;
  u.rate = 1;
  let done = false;
  const finish = () => { if (!done) { done = true; onEnd(); } };
  u.onend = finish;
  // Some browsers have no voice installed and never report the end: move on after the time it would take.
  const fallback = setTimeout(finish, Math.max(4000, text.length * 80));
  synth.speak(u);
  return () => { done = true; clearTimeout(fallback); u.onend = null; synth.cancel(); };
}

export function Tour() {
  const [state, setState] = useState<TourState | null>(null);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [auto, setAuto] = useState(true);
  const stopSpeech = useRef<() => void>(() => {});

  const begin = useCallback((tour: TourState['tour']) => {
    // On the dashboard, the first app card gives the tour an app to show.
    const card = document.querySelector<HTMLAnchorElement>('a.app-card');
    const app = card?.getAttribute('href')?.match(/apps\/([^/]+)/)?.[1];
    const name = card?.querySelector('.app-name')?.textContent ?? undefined;
    const s: TourState = { tour, i: 0, ...(app ? { app } : {}), ...(name ? { name } : {}) };
    write(s); setState(s);
  }, []);
  const end = useCallback(() => { stopSpeech.current(); write(null); setState(null); setRect(null); }, []);
  const move = useCallback((d: number) => setState((s) => {
    if (!s) return s;
    const stops = stopsOf(s.tour).filter((x) => !x.needsApp || s.app);
    const i = s.i + d;
    if (i < 0) return s;
    if (i >= stops.length) { write(null); stopSpeech.current(); setRect(null); return null; }
    const n = { ...s, i }; write(n); return n;
  }), []);

  useEffect(() => {
    try { window.speechSynthesis?.getVoices(); } catch { /* no speech */ }
    setState(read());
    const start = (e: Event) => begin(((e as CustomEvent<{ tour?: 'site' | 'app' }>).detail?.tour) ?? (location.pathname.startsWith('/dashboard') ? 'app' : 'site'));
    const next = () => move(1), stop = () => end();
    window.addEventListener('entoli:tour-start', start);
    window.addEventListener('entoli:tour-next', next);
    window.addEventListener('entoli:tour-stop', stop);
    return () => { window.removeEventListener('entoli:tour-start', start); window.removeEventListener('entoli:tour-next', next); window.removeEventListener('entoli:tour-stop', stop); };
  }, [begin, move, end]);

  // Show the current stop: go to its page, spotlight its element, say it.
  useEffect(() => {
    if (!state) return;
    const stops = stopsOf(state.tour).filter((x) => !x.needsApp || state.app);
    const stop = stops[state.i];
    if (!stop) { end(); return; }
    const path = stop.path.replace(':app', state.app ?? '');
    if (location.pathname !== path) { location.assign(path); return; }
    const el = stop.target ? document.querySelector<HTMLElement>(stop.target) : null;
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const place = () => setRect(el ? el.getBoundingClientRect() : null);
    const t = setTimeout(place, 450);
    window.addEventListener('scroll', place, { passive: true });
    window.addEventListener('resize', place);
    const text = stop.say.replace(/:name/g, state.name ?? 'your app');
    stopSpeech.current = speak(text, () => { if (auto) setTimeout(() => move(1), 700); });
    return () => { clearTimeout(t); window.removeEventListener('scroll', place); window.removeEventListener('resize', place); stopSpeech.current(); };
  }, [state, auto, move, end]);

  useEffect(() => {
    if (!state) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') end(); if (e.key === 'ArrowRight') move(1); if (e.key === 'ArrowLeft') move(-1); };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [state, move, end]);

  if (!state) return null;
  const stops = stopsOf(state.tour).filter((x) => !x.needsApp || state.app);
  const stop = stops[state.i];
  if (!stop) return null;
  const pad = 8;
  return (
    <>
      {rect ? <div className="tour-spot" aria-hidden="true" style={{ top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }} /> : <div className="tour-dim" aria-hidden="true" />}
      <div className="tour-card" role="dialog" aria-label="Entoli tour" aria-live="polite">
        <div className="tour-head"><span className="mk" aria-hidden="true"><i /><i /><i /></span><strong>Entoli</strong><span className="muted mono">{state.i + 1} / {stops.length}</span></div>
        <p>{stop.say.replace(/:name/g, state.name ?? 'your app')}</p>
        <div className="row-actions">
          <button type="button" className="btn small ghost" onClick={() => move(-1)} disabled={state.i === 0}>Back</button>
          <button type="button" className="btn small primary" onClick={() => move(1)}>{state.i === stops.length - 1 ? 'Done' : 'Next'}</button>
          <button type="button" className="btn small ghost" aria-pressed={auto} onClick={() => setAuto((a) => !a)}>{auto ? 'Pause' : 'Play'}</button>
          <button type="button" className="btn small ghost" onClick={end}>Stop</button>
        </div>
      </div>
    </>
  );
}

/** A button that starts the tour. */
export function TourButton({ tour, children = 'Show me around', className = 'btn ghost' }: { tour: 'site' | 'app'; children?: React.ReactNode; className?: string }) {
  return <button type="button" className={className} onClick={() => window.dispatchEvent(new CustomEvent('entoli:tour-start', { detail: { tour } }))}>{children}</button>;
}

/** The tour's voice commands, for any bar ("show me around", "next", "stop the tour"). */
export function tourActs(prefix: 'site' | 'home' | 'studio', defineAct: (name: string, slots: Record<string, never>, h: () => unknown, o?: object) => () => void, tour: 'site' | 'app') {
  const fire = (name: string, detail?: object) => () => { window.dispatchEvent(new CustomEvent(name, detail ? { detail } : undefined)); return null; };
  return [
    defineAct(`${prefix}.tour`, {}, fire('entoli:tour-start', { tour }), { readOnly: true, describe: () => 'Tour', say: () => 'Here we go.' }),
    defineAct(`${prefix}.tourNext`, {}, fire('entoli:tour-next'), { readOnly: true, describe: () => 'Next' }),
    defineAct(`${prefix}.tourStop`, {}, fire('entoli:tour-stop'), { readOnly: true, describe: () => 'Stop the tour' }),
  ];
}
