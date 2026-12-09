/**
 * The command bar and the Stage: one card at a time, in the Entoli brand.
 *
 * Structural rules (from tacit's eui stage):
 *   one card        render() replaces the card; nothing appends a second
 *   their words     what was said is drawn above the card, always
 *   a way out       "Not that" is on every card that could still run
 *   exact           every argument is listed, and the yes carries the
 *                   fingerprint of the card it was drawn on
 */

import type { Entoli, StageState } from './runtime.js';
import type { SpeechProvider } from './voice.js';

const FONTS = 'https://fonts.googleapis.com/css2?family=Sora:wght@500;600;700&family=Hanken+Grotesk:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap';

/**
 * Theme variables (all optional; the defaults are Entoli's brand): --e-ink, --e-paper,
 * --e-lime (accent), --e-lime-text, --e-on-accent, --e-line, --e-muted, --e-warn,
 * --e-font, --e-font-display, --e-font-mono, --e-radius, --e-shadow-exact.
 * @entoli/design generates them from your app's own design system.
 */
export const CSS = `
:where(.entoli){--e-ink:#0E0F0C;--e-paper:#FAFAF7;--e-lime:#A6E01C;--e-lime-text:#4F7A00;--e-line:rgba(14,15,12,.12);--e-muted:rgba(14,15,12,.6);--e-warn:#B42318}
/* the defaults above have no specificity, so a theme wins whatever order the stylesheets load in */
.entoli{
font-family:var(--e-font,'Hanken Grotesk',system-ui,sans-serif);color:var(--e-ink);font-size:15px;line-height:1.45;max-width:640px;width:100%;box-sizing:border-box}
.entoli *{box-sizing:border-box}
.entoli-bar{display:flex;align-items:center;gap:8px;background:var(--e-paper);border:1.5px solid var(--e-ink);border-radius:var(--e-radius,14px);padding:6px 6px 6px 14px}
.entoli-bar:focus-within{box-shadow:0 0 0 3px var(--e-lime)}
.entoli-mark{font-family:var(--e-font-mono,'JetBrains Mono',monospace);font-weight:500;display:inline-flex;align-items:center;gap:2px;user-select:none}
.entoli-wave{display:inline-flex;align-items:center;gap:2px;height:14px}
.entoli-wave i{display:block;width:3px;border-radius:2px;background:var(--e-lime);height:6px}
.entoli-wave i:nth-child(2){height:12px}.entoli-wave i:nth-child(3){height:9px}
.entoli.listening .entoli-wave i{animation:entoli-w .8s ease-in-out infinite alternate}
.entoli.listening .entoli-wave i:nth-child(2){animation-delay:.15s}.entoli.listening .entoli-wave i:nth-child(3){animation-delay:.3s}
@keyframes entoli-w{from{transform:scaleY(.4)}to{transform:scaleY(1.2)}}
.entoli-input{flex:1;min-width:0;border:0;background:transparent;font:inherit;color:inherit;padding:8px 4px;outline:none}
.entoli-btn{font:600 14px var(--e-font,'Hanken Grotesk',system-ui,sans-serif);border-radius:calc(var(--e-radius,14px) * .7);border:1.5px solid var(--e-ink);background:var(--e-paper);color:var(--e-ink);padding:8px 14px;cursor:pointer;min-height:40px}
.entoli-btn:focus-visible{outline:3px solid var(--e-lime);outline-offset:2px}
.entoli-btn.primary{background:var(--e-ink);color:var(--e-paper)}
.entoli-btn.go{background:var(--e-lime);color:var(--e-on-accent,#0E0F0C);border-color:var(--e-ink)}
.entoli-btn.ghost{border-color:transparent;background:transparent;text-decoration:underline}
.entoli-mic{width:40px;padding:0;display:inline-flex;align-items:center;justify-content:center}
.entoli-said{display:inline-block;margin:12px 0 6px;padding:4px 12px;background:var(--e-paper);border:1px solid var(--e-line);border-radius:999px;color:var(--e-muted);font-size:14px}
.entoli-said q{color:var(--e-ink);font-style:normal}
.entoli-reply{margin:0 0 8px;padding:8px 12px;border-left:3px solid var(--e-lime);background:var(--e-paper);border-radius:0 calc(var(--e-radius,14px) * .7) calc(var(--e-radius,14px) * .7) 0;font-size:15px}
.entoli-card{background:var(--e-paper);border:1.5px solid var(--e-ink);border-radius:calc(var(--e-radius,14px) * 1.15);padding:16px;position:relative;overflow:hidden}
.entoli-kicker{font:500 11px var(--e-font-mono,'JetBrains Mono',monospace);letter-spacing:.08em;text-transform:uppercase;color:var(--e-muted)}
.entoli-kicker b{color:var(--e-lime-text);font-weight:500}
.entoli-title{font:600 20px var(--e-font-display,'Sora',system-ui,sans-serif);margin:4px 0 8px;letter-spacing:-.01em}
.entoli-args{list-style:none;margin:8px 0;padding:0;border-top:1px solid var(--e-line)}
.entoli-plan{list-style:none;margin:8px 0;padding:0;display:grid;gap:4px;counter-reset:step}
.entoli-step{display:flex;gap:10px;align-items:baseline;padding:7px 10px;border:1px solid var(--e-line);border-radius:10px}
.entoli-step-mark{font-weight:700;width:1em;text-align:center}
.entoli-step.done{border-color:var(--e-lime,#A6E01C)}.entoli-step.done .entoli-step-mark{color:var(--e-lime-text,#4F7A00)}
.entoli-step.running{border-color:var(--e-ink)}.entoli-step.failed{border-color:#B42318}.entoli-step.failed .entoli-step-mark{color:#B42318}
.entoli-step.skipped{opacity:.6}
.entoli .sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
.entoli-args li{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid var(--e-line)}
.entoli-args span{color:var(--e-muted)}
.entoli-args code{font-family:var(--e-font-mono,'JetBrains Mono',monospace);font-size:13px;word-break:break-all;text-align:right}
.entoli-why{font-size:13px;color:var(--e-muted);margin:6px 0 0}
.entoli-msg{margin:4px 0}
.entoli-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.entoli-hold{position:absolute;left:0;bottom:0;height:4px;background:var(--e-lime);width:0}
.entoli-hold.run{transition-property:width;transition-timing-function:linear;width:100%}
.entoli-card.exact{border-width:2px;box-shadow:var(--e-shadow-exact,4px 4px 0 var(--e-ink))}
.entoli-card.blocked,.entoli-card.error{border-color:var(--e-warn)}
.entoli-receipts{list-style:none;margin:12px 0 0;padding:0;font-size:13px;color:var(--e-ink)}
.entoli-receipts:not(:empty){background:var(--e-paper);border:1px solid var(--e-line);border-radius:calc(var(--e-radius,14px) * .85);padding:0 10px}
.entoli-receipts li:first-child{border-top:0}
.entoli-receipts li{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 2px;border-top:1px dashed var(--e-line)}
.entoli-receipts li.undone{color:var(--e-muted);text-decoration:line-through}
.entoli-receipts .entoli-btn{min-height:32px;padding:4px 10px;font-size:13px}
.entoli-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
@media (prefers-reduced-motion:reduce){.entoli-hold.run{transition-duration:0s!important}.entoli.listening .entoli-wave i{animation:none}}
`;

export type StageOptions = {
  /** Inject the Sora / Hanken Grotesk / JetBrains Mono stylesheet. Default true. */
  fonts?: boolean;
  placeholder?: string;
  speech?: SpeechProvider;
  /** Read results aloud in voice mode. Default true. */
  speak?: boolean;
  document?: Document;
};

export type StageHandle = { destroy(): void; root: HTMLElement; listen(): Promise<void> };

function h<K extends keyof HTMLElementTagNameMap>(doc: Document, tag: K, attrs: Record<string, string> = {}, ...kids: (Node | string | null | undefined | false)[]): HTMLElementTagNameMap[K] {
  const el = doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') el.className = v;
    else el.setAttribute(k, v);
  }
  for (const k of kids) if (k !== null && k !== undefined && k !== false) el.append(typeof k === 'string' ? doc.createTextNode(k) : k);
  return el;
}

function injectOnce(doc: Document, fonts: boolean): void {
  if (!doc.getElementById('entoli-css')) {
    const st = doc.createElement('style');
    st.id = 'entoli-css';
    st.textContent = CSS;
    doc.head.append(st);
  }
  if (fonts && !doc.getElementById('entoli-fonts')) {
    const l = doc.createElement('link');
    l.id = 'entoli-fonts';
    l.rel = 'stylesheet';
    l.href = FONTS;
    doc.head.append(l);
  }
}

const KICKER: Partial<Record<StageState['phase'], string>> = {
  hold: 'Doing this', confirm: 'Needs a yes', exact: 'Exactly this', ask: 'One thing missing',
  narrow: 'Which one?', blocked: 'Not by typing', answer: 'From this app', none: 'Not here',
  running: 'Working', done: 'Done', error: 'Stopped', thinking: 'Reading',
  waiting: 'Waiting for a yes',
};

export function renderStage(entoli: Entoli, el: HTMLElement, opts: StageOptions = {}): StageHandle {
  const doc = opts.document ?? el.ownerDocument;
  injectOnce(doc, opts.fonts ?? true);
  const voice = entoli.mode !== 'text' && !!opts.speech?.supported;

  const root = h(doc, 'div', { class: 'entoli', 'data-entoli': '', role: 'region', 'aria-label': 'Ask this app' });
  const input = h(doc, 'input', { class: 'entoli-input', type: 'text', 'aria-label': 'Ask this app', placeholder: opts.placeholder ?? (voice ? 'Say or type what you want' : 'Type what you want'), autocomplete: 'off', enterkeyhint: 'go' });
  const mark = h(doc, 'span', { class: 'entoli-mark', 'aria-hidden': 'true' }, '>', h(doc, 'span', { class: 'entoli-wave' }, h(doc, 'i'), h(doc, 'i'), h(doc, 'i')));
  const mic = voice ? h(doc, 'button', { class: 'entoli-btn entoli-mic', type: 'button', 'aria-label': 'Speak' }) : null;
  if (mic) mic.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
  const go = h(doc, 'button', { class: 'entoli-btn primary', type: 'submit' }, 'Go');
  const form = h(doc, 'form', { class: 'entoli-bar', role: 'search' }, mark, input, mic, go);
  const stage = h(doc, 'div', { class: 'entoli-stage', 'aria-live': 'polite' });
  const receipts = h(doc, 'ul', { class: 'entoli-receipts', 'aria-label': 'Recent actions' });
  root.append(form, stage, receipts);
  el.append(root);

  let lastSpoken = '';

  const submit = (text: string, channel: 'text' | 'voice') => {
    void entoli.hear(text, { channel });
  };

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const t = input.value;
    input.value = '';
    submit(t, 'text');
  });

  const listen = async () => {
    if (!opts.speech?.supported) return;
    root.classList.add('listening');
    try {
      const said = await opts.speech.listen({ onPartial: (p) => { input.value = p; } });
      input.value = '';
      if (said) submit(said, 'voice');
    } catch (e) {
      stage.replaceChildren(h(doc, 'p', { class: 'entoli-msg' }, `Microphone: ${(e as Error).message}`));
    } finally {
      root.classList.remove('listening');
    }
  };
  mic?.addEventListener('click', () => void listen());

  const btn = (label: string, cls: string, fn: () => void, attrs: Record<string, string> = {}) => {
    const b = h(doc, 'button', { class: `entoli-btn ${cls}`, type: 'button', ...attrs }, label);
    b.addEventListener('click', fn);
    return b;
  };

  const render = (s: StageState) => {
    // Receipts.
    receipts.replaceChildren(...s.receipts.slice(0, 5).map((r) =>
      h(doc, 'li', { class: r.undone ? 'undone' : '' }, h(doc, 'span', {}, r.summary),
        r.undoable && !r.undone ? btn('Undo', '', () => void entoli.undo(r.id), { 'aria-label': `Undo ${r.summary}` }) : null)));

    if (s.phase === 'idle' && !s.message) { stage.replaceChildren(); return; }

    const said = s.said ? h(doc, 'p', { class: 'entoli-said' }, 'You: ', h(doc, 'q', {}, s.said)) : null;
    // Layer 2: what the AI said back, above the card.
    const reply = s.reply && s.phase !== 'answer' ? h(doc, 'p', { class: 'entoli-reply' }, s.reply) : null;
    const card = h(doc, 'div', { class: `entoli-card ${s.phase}`, 'data-phase': s.phase });
    const kicker = h(doc, 'div', { class: 'entoli-kicker' }, KICKER[s.phase] ?? '', s.via === 'model' ? h(doc, 'b', {}, ' · read by AI') : null);
    card.append(kicker);
    if (s.title && s.phase !== 'answer' && s.phase !== 'none') card.append(h(doc, 'div', { class: 'entoli-title' }, s.title));
    // Layer 3: the plan, as a checklist that ticks as the steps run.
    if (s.plan && s.plan.length) {
      const mark: Record<string, string> = { waiting: '○', running: '◐', done: '✓', failed: '✕', skipped: '–' };
      card.append(h(doc, 'ol', { class: 'entoli-plan', 'aria-label': 'Plan' }, ...s.plan.map((st) =>
        h(doc, 'li', { class: `entoli-step ${st.status}`, 'data-status': st.status },
          h(doc, 'span', { class: 'entoli-step-mark', 'aria-hidden': 'true' }, mark[st.status] ?? ''),
          h(doc, 'span', {}, st.summary),
          h(doc, 'span', { class: 'sr-only' }, ` (${st.status})`)))));
    }
    if (!s.plan && s.args && s.args.length && ['hold', 'confirm', 'exact', 'ask', 'running', 'done'].includes(s.phase)) {
      card.append(h(doc, 'ul', { class: 'entoli-args' }, ...s.args.map((a) => h(doc, 'li', {}, h(doc, 'span', {}, a.label), h(doc, 'code', {}, a.display)))));
    }
    if (s.message) card.append(h(doc, 'p', { class: 'entoli-msg' }, s.message));
    // Roles, on the approver's device: each waiting request with its own yes and no.
    if (s.requests && s.requests.length) {
      card.append(h(doc, 'ul', { class: 'entoli-requests', 'aria-label': 'Waiting for your yes' }, ...s.requests.map((r) =>
        h(doc, 'li', {}, h(doc, 'span', {}, `${r.by ? `${r.by}: ` : ''}${r.summary}`),
          btn('Yes', 'primary', () => void entoli.decideApproval(r.id, true), { 'aria-label': `Approve ${r.summary}` }),
          btn('No', '', () => void entoli.decideApproval(r.id, false), { 'aria-label': `Decline ${r.summary}` })))));
    }
    if (s.why && s.phase !== 'blocked') card.append(h(doc, 'p', { class: 'entoli-why' }, s.why));

    const actions = h(doc, 'div', { class: 'entoli-actions' });
    switch (s.phase) {
      case 'hold': {
        actions.append(btn('Do it now', 'primary', () => void entoli.confirm()), btn('Not that', '', () => entoli.notThat()));
        const bar = h(doc, 'div', { class: 'entoli-hold', role: 'progressbar', 'aria-label': 'Running shortly' });
        card.append(bar);
        const left = Math.max(0, (s.holdEndsAt ?? 0) - Date.now());
        bar.style.transitionDuration = `${left || s.holdMs || 0}ms`;
        // Next frame, so the transition runs from 0.
        const raf = (doc.defaultView?.requestAnimationFrame ?? ((f: () => void) => setTimeout(f, 16))).bind(doc.defaultView);
        raf(() => bar.classList.add('run'));
        break;
      }
      case 'confirm':
        // Roles: the yes here sends the request to whoever must approve it.
        actions.append(btn(s.approval ? `Ask ${s.approval}` : 'Yes, do it', 'primary', () => void entoli.confirm()), btn('Not that', '', () => entoli.notThat()));
        break;
      case 'exact': {
        const fp = s.fingerprint ?? '';
        actions.append(btn('Do exactly this', 'go', () => void entoli.confirm(fp), { 'data-fingerprint': fp }), btn('Not that', '', () => entoli.notThat()));
        break;
      }
      case 'ask':
        if (s.ask) {
          card.append(h(doc, 'p', { class: 'entoli-msg' }, s.ask.prompt));
          for (const o of s.ask.options ?? []) actions.append(btn(o, '', () => void entoli.hear(o, { channel: s.channel ?? 'text' })));
        }
        actions.append(btn('Not that', 'ghost', () => entoli.notThat()));
        input.focus();
        break;
      case 'narrow':
      case 'none':
        for (const c of s.choices ?? []) actions.append(btn(c.title, '', () => void entoli.choose(c.act)));
        actions.append(btn('Not that', 'ghost', () => entoli.notThat()));
        break;
      case 'thinking':
      case 'running':
        actions.append(btn('Not that', 'ghost', () => entoli.notThat()));
        break;
      default:
        actions.append(btn('Close', 'ghost', () => entoli.reset()));
    }
    card.append(actions);
    stage.replaceChildren(...([said, reply, card].filter(Boolean) as HTMLElement[]));

    // Max speaks back (Base stays quiet unless the app asks with speak: true): the AI's reply first, otherwise the outcome.
    const spoken = s.reply && (s.phase === 'hold' || s.phase === 'confirm' || s.phase === 'exact' || s.phase === 'ask' || s.phase === 'answer') ? s.reply
      : s.phase === 'answer' || s.phase === 'done' || s.phase === 'blocked' ? s.message : undefined;
    if (voice && (opts.speak ?? entoli.mode === 'max') && s.channel === 'voice' && spoken && spoken !== lastSpoken) {
      lastSpoken = spoken;
      opts.speech?.speak?.(spoken);
    }
  };

  const off = entoli.subscribe(render);
  return {
    root,
    listen,
    destroy() {
      off();
      root.remove();
    },
  };
}
