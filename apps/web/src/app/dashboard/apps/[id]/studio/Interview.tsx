'use client';
/**
 * The voice interview. Turn the microphone on once: Entoli asks out loud, you answer out loud, it asks the next
 * question; nothing to type, nothing to click. Typing works too. The context bar shows how much Entoli
 * understands about your app (it stops at 99%: there is always more to learn).
 */
import { browserLive, type LiveProvider } from '@entoli/sdk';
import { useEffect, useRef, useState, useTransition } from 'react';
import { answerInterviewAction, setCategoryAction, startInterviewAction, type InterviewView } from './actions';
import { CATEGORIES } from '@/lib/classify';

export function Interview({ appId, initial }: { appId: string; initial: InterviewView | null }) {
  const [v, setV] = useState<InterviewView | null>(initial);
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState('');
  const [typed, setTyped] = useState('');
  const [note, setNote] = useState('');
  const [pending, start] = useTransition();
  const voice = useRef<LiveProvider | null>(null);
  const busy = useRef(false);

  useEffect(() => () => voice.current?.stop(), []);
  // The bar changed the category by voice: show the new questions.
  useEffect(() => {
    const on = (e: Event) => setV((e as CustomEvent<InterviewView>).detail);
    window.addEventListener('entoli:interview-view', on);
    return () => window.removeEventListener('entoli:interview-view', on);
  }, []);
  // "Interview me" from the bar: the page's live voice hands the microphone to the interview.
  useEffect(() => {
    const go = () => { window.dispatchEvent(new CustomEvent('entoli:live-stop')); document.getElementById('s2')?.scrollIntoView({ behavior: 'smooth' }); if (!voice.current) void micOn(); };
    window.addEventListener('entoli:interview-start', go);
    return () => window.removeEventListener('entoli:interview-start', go);
  });

  const send = (text: string, via: 'voice' | 'text') => {
    if (!text.trim() || busy.current) return;
    busy.current = true;
    setHeard(text);
    start(async () => {
      try {
        const next = await answerInterviewAction(appId, text, via);
        setV(next);
        if (next.error) setNote(next.error);
        else if (next.question && voice.current) voice.current.say(next.question);
        else if (!next.question && voice.current) voice.current.say('That is everything I wanted to ask. Thank you.');
      } catch (e) { setNote((e as Error).message); }
      finally { busy.current = false; }
    });
  };

  const begin = () => start(async () => { const next = await startInterviewAction(appId); setV(next); if (voice.current && next.question) voice.current.say(next.question); });

  async function micOn() {
    setNote('');
    const p = browserLive();
    if (!p.supported) { setNote('This browser cannot listen continuously. Chrome, Edge and Safari can; you can also type your answers.'); return; }
    voice.current = p;
    await p.start({ onTranscript: (t) => send(t, 'voice'), onSpeechStart: () => p.interrupt(), onError: (e) => setNote(e.message) });
    setListening(true);
    if (!v) begin(); else if (v.question) p.say(v.question);
  }
  function micOff() { voice.current?.stop(); voice.current = null; setListening(false); }

  if (!v) {
    return (
      <div className="stack">
        <p className="lead">A few questions about your app. Speaking is fastest.</p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn primary" onClick={() => void micOn()} disabled={pending}>Start by voice</button>
          <button type="button" className="btn" onClick={begin} disabled={pending}>Start by typing</button>
        </div>
        {note ? <p className="field-err" role="alert">{note}</p> : null}
      </div>
    );
  }

  return (
    <div className="stack interview">
      <div className="context" aria-label="How well Entoli understands your app">
        <div className="context-head"><strong>Understanding</strong><span className="mono">{v.context}%</span><label className="cat-pick"><span className="sr-only">What kind of app is this?</span><select value={v.categoryId} disabled={pending} title="Not right? Choose the kind of app: the questions follow." onChange={(e) => { const id = e.target.value; start(async () => { const next = await setCategoryAction(appId, id); setV(next); if (voice.current && next.question) voice.current.say(next.question); }); }}>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label></div>
        <div className="meter big" role="progressbar" aria-valuenow={v.context} aria-valuemin={0} aria-valuemax={99}><i style={{ width: `${v.context}%` }} /></div>
      </div>

      {v.question ? (
        <div className="question" aria-live="polite">
          <span className="kicker">Entoli asks</span>
          <p>{v.question}</p>
        </div>
      ) : <p className="notice" role="status">That is everything for now. Add anything else below.</p>}

      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <button type="button" className={`orb ${listening ? (pending ? 'speaking' : 'listening') : 'off'}`} aria-pressed={listening} aria-label={listening ? 'Turn the microphone off' : 'Answer by voice'} onClick={() => (listening ? micOff() : void micOn())}>
          <i /><i /><i /><i /><i />
        </button>
        <span className="orb-label" role="status">{listening ? (pending ? 'Thinking…' : 'Listening · microphone on') : 'Microphone off'}</span>
        {heard && listening ? <span className="muted" style={{ fontSize: 13 }}>Heard: “{heard}”</span> : null}
      </div>

      <form onSubmit={(e) => { e.preventDefault(); send(typed, 'text'); setTyped(''); }} style={{ display: 'flex', gap: 8 }}>
        <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={v.question ? 'Or type… ("skip" works)' : 'Anything else?'} aria-label="Your answer" />
        <button className="btn" disabled={pending || !typed.trim()}>{pending ? 'Thinking…' : 'Answer'}</button>
      </form>
      {note ? <p className="field-err" role="alert">{note}</p> : null}

      {v.turns.length ? (
        <details>
          <summary>What you have said ({v.turns.length})</summary>
          <ol className="transcript">{v.turns.map((t, i) => <li key={i}><span className="muted">{t.q}</span><br />{t.a ?? <em className="muted">skipped</em>} {t.via === 'voice' ? <span className="pill">spoken</span> : null}</li>)}</ol>
        </details>
      ) : null}
    </div>
  );
}
