'use client';
/**
 * Add an app: three ways in, one form. Only the fields for the chosen way are
 * shown, the repository is checked as it is typed (same rules as the server),
 * and the button says what is happening while the server works, because
 * drafting a skill or copying a repository takes a while.
 */
import { useId, useState } from 'react';
import { Submit } from '@/components/Submit';
import { Info } from '@/components/Info';
import { parseRepoSpec } from '@/lib/repo-spec';

type Mode = 'connect' | 'blank' | 'rebuild';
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

      <fieldset className="choice">
        <legend className="legend">Depth</legend>
        <label className="choice-card">
          <input type="radio" name="level" value="L1" defaultChecked />
          <strong>Layer 1 · Menus <Info label="About Layer 1">People say or type what they want; their own device matches it to one of your features. No AI at runtime, so no running cost. Best for clear, short actions.</Info></strong>
          <span className="muted">No AI · free to run</span>
        </label>
        <label className="choice-card">
          <input type="radio" name="level" value="L2" disabled={!allowL2} />
          <strong>Layer 2 · AI <Info label="About Layer 2">Entoli understands whole sentences ("book Maya for Friday at 3"), answers questions about your app and fills in the details, then acts through your menus. A deeper interview and integration: about twice the tokens.</Info></strong>
          <span className="muted">{allowL2 ? 'Understands sentences · uses more tokens' : <>With the subscription · <a href="/dashboard/billing">subscribe</a></>}</span>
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
