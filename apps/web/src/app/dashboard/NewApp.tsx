'use client';
/**
 * Add an app: three ways in, one form. Only the fields for the chosen way are
 * shown, the repository is checked as it is typed (same rules as the server),
 * and the button says what is happening while the server works, because
 * drafting a skill or copying a repository takes a while.
 */
import { useId, useState } from 'react';
import { Submit } from '@/components/Submit';
import { parseRepoSpec } from '@/lib/repo-spec';

type Mode = 'connect' | 'blank' | 'rebuild';
type Action = (form: FormData) => void | Promise<void>;

const MODES: { id: Mode; title: string; hint: string }[] = [
  { id: 'connect', title: 'Connect a repository', hint: 'Your app exists. Entoli reads it, read-only, and maps what people can do.' },
  { id: 'blank', title: 'Start from empty', hint: 'Describe it. Entoli writes the skill first and a starter that runs.' },
  { id: 'rebuild', title: 'Copy and rebuild', hint: 'Rebuild an existing app on Entoli. The original is kept beside it.' },
];

const TEMPLATES = [
  { id: 'static', title: 'Plain HTML and JavaScript', hint: 'starts at once' },
  { id: 'vite', title: 'Vite + React', hint: 'npm install first' },
  { id: 'next', title: 'Next.js', hint: 'slower first start' },
];

export function NewApp({ connect, start, first }: { connect: Action; start: Action; first: boolean }) {
  const [mode, setMode] = useState<Mode>('connect');
  const [repo, setRepo] = useState('');
  const [name, setName] = useState('');
  const [touchedName, setTouchedName] = useState(false);
  const id = useId();
  const spec = repo.trim() ? parseRepoSpec(repo) : null;
  const repoError = repo.trim() && !spec ? 'Use owner/name, owner/name#folder for an app inside a monorepo, or a github.com link.' : '';
  const needsRepo = mode === 'rebuild';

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
    <form action={mode === 'connect' ? connect : start} className="card stack" aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`} style={{ margin: 0 }}>{first ? 'Add your first app' : 'Add an app'}</h2>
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
            {repoError || (spec ? `${spec.repo}${spec.subdir ? ` · folder ${spec.subdir}` : ''}${mode === 'connect' ? ' · public repos work at once; private ones need the read-only GitHub App' : ''}` : mode === 'connect' ? 'Optional now: you can add it later.' : '')}
          </span>
        </label>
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
            <span className="muted field-hint">A sentence or two: what people do in it. Entoli turns it into screens and features you can change.</span>
          </label>
          <fieldset className="choice compact">
            <legend style={{ fontWeight: 600, fontSize: 14, marginBottom: 6 }}>Built with</legend>
            {TEMPLATES.map((t, i) => (
              <label key={t.id} className="choice-card">
                <input type="radio" name="template" value={t.id} defaultChecked={i === 0} />
                <strong>{t.title}</strong>
                <span className="muted">{t.hint}</span>
              </label>
            ))}
          </fieldset>
        </>
      ) : null}

      <fieldset className="choice">
        <legend style={{ fontWeight: 600, fontSize: 14, marginBottom: 6 }}>How deep should Entoli go?</legend>
        <label className="choice-card">
          <input type="radio" name="level" value="L1" defaultChecked />
          <strong>Layer 1: the menus answer</strong>
          <span className="muted">People say or type what they want; their device matches it to one of your features and the menu does it. No AI at runtime, so no running cost. Best for apps with clear, short actions.</span>
        </label>
        <label className="choice-card">
          <input type="radio" name="level" value="L2" />
          <strong>Layer 2: Entoli's AI answers</strong>
          <span className="muted">Entoli understands whole sentences ("book Maya for Friday at 3"), answers questions about your app and fills in the details, then makes the change through your menus. Deeper interview and integration, so it uses about twice the tokens.</span>
        </label>
      </fieldset>

      <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <Submit className="btn primary" pending={pendingText} disabled={!!repoError || (needsRepo && !spec)}>
          {mode === 'connect' ? 'Create the app' : mode === 'blank' ? 'Start the project' : 'Copy and start'}
        </Submit>
      </div>
    </form>
  );
}
