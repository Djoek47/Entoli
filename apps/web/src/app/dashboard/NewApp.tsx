'use client';
/**
 * Add an app: three ways in, one form. Only the fields for the chosen way are
 * shown, the repository is checked as it is typed (same rules as the server),
 * and the button says what is happening while the server works, because
 * drafting a skill or copying a repository takes a while.
 */
import { useEffect, useId, useState } from 'react';
import { Submit } from '@/components/Submit';
import { Info } from '@/components/Info';
import { parseRepoSpec } from '@/lib/repo-spec';
import { LEVELS, VOICES, type Level, type Voice } from '@/lib/layers';

type Mode = 'connect' | 'blank' | 'rebuild';
type Repo = { fullName: string; description: string | null; private: boolean; pushedAt: string | null };
type Action = (form: FormData) => void | Promise<void>;

const MODES: { id: Mode; title: string; hint: string }[] = [
  { id: 'connect', title: 'My app exists', hint: 'Connect its repository' },
  { id: 'blank', title: 'I have an idea', hint: 'Describe it' },
  { id: 'rebuild', title: 'Rebuild an app', hint: 'The original is kept' },
];

const TEMPLATES = [
  { id: 'static', title: 'HTML + JS', hint: 'instant' },
  { id: 'vite', title: 'Vite + React', hint: '' },
  { id: 'next', title: 'Next.js', hint: '' },
];

export function NewApp({ connect, start, first, allowL2 = true }: { connect: Action; start: Action; first: boolean; allowL2?: boolean }) {
  const [mode, setMode] = useState<Mode>('connect');
  const [repo, setRepo] = useState('');
  const [name, setName] = useState('');
  const [touchedName, setTouchedName] = useState(false);
  const [level, setLevel] = useState<Level>('L1');
  const [voice, setVoice] = useState<Voice>('voice');
  // Layers 2 and 3 always have a voice.
  const v: Voice = level !== 'L1' && voice === 'text' ? 'voice' : voice;
  const id = useId();
  const spec = repo.trim() ? parseRepoSpec(repo) : null;
  const needsRepo = mode === 'rebuild';

  // The person's own repositories, listed under the field: click one instead of typing it.
  const [repos, setRepos] = useState<Repo[] | null>(null);
  const [reposNote, setReposNote] = useState('');
  useEffect(() => {
    if (mode === 'blank' || repos) return;
    let live = true;
    fetch('/api/github/repos').then((r) => r.json()).then((b: { repos?: Repo[]; reason?: string; error?: string }) => {
      if (!live) return;
      setRepos(b.repos ?? []);
      setReposNote(b.reason ? `${b.reason[0]!.toUpperCase()}${b.reason.slice(1)}.` : b.error ? 'Sign in with GitHub to see your repositories here.' : '');
    }).catch(() => { if (live) { setRepos([]); setReposNote('Could not list your repositories.'); } });
    return () => { live = false; };
  }, [mode, repos]);
  const q = repo.trim().toLowerCase();
  const shown = (repos ?? []).filter((r) => !q || r.fullName.toLowerCase().includes(q)).slice(0, 6);
  const picked = spec && repos?.some((r) => r.fullName.toLowerCase() === spec.repo.toLowerCase());
  // While the text still matches some of their repositories it is a search, not a mistake.
  const repoError = repo.trim() && !spec && !shown.length ? 'Use owner/name, owner/name#folder for an app inside a monorepo, or a github.com link.' : '';

  // Suggest a name from the repository until the person types their own.
  const onRepo = (v: string) => {
    setRepo(v);
    const s = parseRepoSpec(v);
    if (!touchedName && s) {
      const last = (s.subdir ?? s.repo.split('/')[1] ?? '').split('/').pop() ?? '';
      setName(last.replace(/[-_.]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()).trim());
    }
  };

  const pendingText = mode === 'blank' ? 'Writing the skill and the starter… (up to a minute)' : mode === 'rebuild' ? 'Copying the original…' : 'Creating…';

  return (
    <form action={mode === 'connect' ? connect : start} className="stack" aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`} className="sr-only">{first ? 'Add your first app' : 'Add an app'}</h2>
      <fieldset className="choice">
        <legend className="sr-only">How do you want to start?</legend>
        {MODES.map((m) => (
          <label key={m.id} className={`choice-card${mode === m.id ? ' on' : ''}`}>
            <input type="radio" name="mode" value={m.id} checked={mode === m.id} onChange={() => setMode(m.id)} />
            <strong>{m.title}</strong>
            <span className="muted">{m.hint}</span>
          </label>
        ))}
      </fieldset>
      {mode !== 'connect' ? <input type="hidden" name="how" value={mode} /> : null}

      {mode !== 'blank' ? (
        <label>
          {mode === 'rebuild' ? 'The original repository' : 'GitHub repository'}
          <input
            name="repo" value={repo} onChange={(e) => onRepo(e.target.value)} required={needsRepo}
            placeholder="owner/name, owner/name#apps/web, or a github.com link" autoComplete="off" spellCheck={false}
            aria-invalid={!!repoError} aria-describedby={`${id}-repo`}
          />
          <span id={`${id}-repo`} className={repoError ? 'field-err' : 'muted field-hint'}>
            {repoError || (spec ? `✓ ${spec.repo}${spec.subdir ? ` · ${spec.subdir}` : ''}` : '')}
          </span>
        </label>
      ) : null}
      {mode !== 'blank' && !picked ? (
        <div className="repo-pick" aria-live="polite">
          {repos === null ? <span className="muted">Loading your repositories…</span>
            : shown.length ? (
              <ul aria-label="Your repositories">
                {shown.map((r) => (
                  <li key={r.fullName}>
                    <button type="button" onClick={() => onRepo(r.fullName)}>
                      <strong>{r.fullName}</strong>{r.private ? <span className="pill">private</span> : null}
                      {r.description ? <span className="muted">{r.description}</span> : null}
                    </button>
                  </li>
                ))}
              </ul>
            ) : <span className="muted">{reposNote || (q ? 'None of your repositories match. Type owner/name for any public one.' : 'No repositories found.')}</span>}
        </div>
      ) : null}

      <label>
        Name
        <input name="name" required maxLength={80} value={name} onChange={(e) => { setName(e.target.value); setTouchedName(true); }} placeholder={mode === 'blank' ? 'Todos' : 'Fieldnotes'} />
      </label>

      {mode === 'blank' ? (
        <>
          <label>
            Describe the app
            <textarea name="description" rows={3} maxLength={2000} required placeholder="A todo list with a done screen. I can add, complete and clear todos." />
          </label>
          <fieldset className="choice compact">
            <legend className="legend">Built with</legend>
            {TEMPLATES.map((t, i) => (
              <label key={t.id} className="choice-card">
                <input type="radio" name="template" value={t.id} defaultChecked={i === 0} />
                <strong>{t.title}</strong>
                {t.hint ? <span className="muted">{t.hint}</span> : null}
              </label>
            ))}
          </fieldset>
        </>
      ) : null}

      <fieldset className="choice three">
        <legend className="legend">How deep</legend>
        {LEVELS.map((l) => {
          const locked = l.id !== 'L1' && !allowL2;
          return (
            <label key={l.id} className={`choice-card depth d${l.id.slice(1)}${level === l.id ? ' on' : ''}`}>
              <input type="radio" name="level" value={l.id} checked={level === l.id} disabled={locked} onChange={() => setLevel(l.id)} />
              <span className="gauge" aria-hidden="true">{[1, 2, 3].map((n) => <i key={n} className={n <= Number(l.id.slice(1)) ? 'f' : ''} />)}</span>
              <strong>{l.name} <Info label={`About ${l.name}`}>{l.detail}</Info></strong>
              <span className="muted">{locked ? <>With the subscription · <a href="/dashboard/billing">subscribe</a></> : l.short}</span>
            </label>
          );
        })}
      </fieldset>

      <fieldset className="choice three">
        <legend className="legend">How people talk to it <Info label="About Base and Max">Base: people speak (or type) and it acts, showing what it did. Max: the same, and it speaks back. Layers 2 and 3 always have a voice; text only is for Layer 1.</Info></legend>
        {VOICES.map((o) => {
          const off = o.id === 'text' && level !== 'L1';
          return (
            <label key={o.id} className={`choice-card talk t-${o.id}${v === o.id ? ' on' : ''}`}>
              <input type="radio" name="voice" value={o.id} checked={v === o.id} disabled={off} onChange={() => setVoice(o.id)} />
              <span className="wave" aria-hidden="true">{o.id === 'text' ? <b>Aa</b> : [1, 2, 3, 4].map((n) => <i key={n} />)}</span>
              <strong>{o.name}</strong>
              <span className="muted">{off ? 'Layer 1 only' : o.short}</span>
            </label>
          );
        })}
      </fieldset>

      <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <Submit className="btn primary" pending={pendingText} disabled={(!!repo.trim() && !spec) || (needsRepo && !spec)}>
          {mode === 'connect' ? 'Create the app' : mode === 'blank' ? 'Start the project' : 'Copy and start'}
        </Submit>
      </div>
    </form>
  );
}
