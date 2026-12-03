import { desc, eq } from 'drizzle-orm';
import { feedback } from '@/db/schema';
import { loadApp } from '@/lib/app-page';
import { latestPlan, listAnalyses } from '@/lib/analysis';
import { getInterview } from '@/lib/interview-store';
import { currentQuestion } from '@/lib/interview';
import { progressOf } from '@/lib/progress';
import { latestSandbox } from '@/lib/sandbox-boot';
import { Submit } from '@/components/Submit';
import { Info } from '@/components/Info';
import { applyPresetAction, extractDesignAction, startAnalysisAction } from '../../../actions';
import { PRESETS, presetOf } from '@/lib/style-presets';
import { levelOf, shortLabel } from '@/lib/layers';
import { Refresh } from '../analyze/Refresh';
import { Interview } from './Interview';
import { PhonePreview } from './PhonePreview';

export const metadata = { title: 'Studio' };
export const maxDuration = 300;

const STEPS = [
  { id: 'read', stage: 'read', title: 'Read your app' },
  { id: 'interview', stage: 'interview', title: 'Tell Entoli about it' },
  { id: 'style', stage: 'style', title: 'Match your style' },
  { id: 'integrate', stage: 'integrate', title: 'Integrate' },
  { id: 'try', stage: 'feedback', title: 'Try it on a phone' },
  { id: 'ship', stage: null, title: 'Ship' },
] as const;

export default async function StudioPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { app, db, skill } = await loadApp(params);
  const sp = await searchParams;
  const base = `/dashboard/apps/${app.id}`;
  const builtIn = app.origin?.kind === 'blank' && !app.repo;
  const [progress, runs, plan, iv, [sbx], fb] = await Promise.all([
    progressOf(db, app), listAnalyses(db, app.id, 1), latestPlan(db, app.id), getInterview(db, app.id), latestSandbox(db, app.id),
    db.select({ act: feedback.act, verdict: feedback.verdict }).from(feedback).where(eq(feedback.appId, app.id)).orderBy(desc(feedback.createdAt)),
  ]);
  const running = runs[0]?.status === 'queued' || runs[0]?.status === 'running';
  const verdicts: Record<string, 'good' | 'fix'> = {};
  for (const f of fb) if (!(f.act in verdicts)) verdicts[f.act] = f.verdict;
  const doneOf = (stage: string | null) => (stage ? progress.stages.find((s) => s.id === stage)!.done : progress.percent === 100 ? 1 : 0);
  const mark = (stage: string | null) => (doneOf(stage) >= 1 ? 'done' : doneOf(stage) > 0 ? 'part' : 'todo');
  // The open step: the one asked for, else the first one not finished.
  const open = STEPS.find((s) => s.id === sp.step) ?? STEPS.find((s) => doneOf(s.stage) < 1) ?? STEPS.at(-1)!;
  const kind = (plan?.profile as { label?: string } | undefined)?.label;

  // What a finished step came to, in a few words (shown when the step is closed).
  const summary = (id: string): string | null => {
    switch (id) {
      case 'read': return skill ? `${skill.acts.length} features · ${skill.map.filter((n) => n.kind === 'screen').length} screen${skill.map.filter((n) => n.kind === 'screen').length === 1 ? '' : 's'}` : null;
      case 'interview': return iv ? `${iv.context}% · ${iv.classification.label.split(' (')[0]}` : null;
      case 'style': { const p = (app.design as { preset?: string } | null)?.preset; return p ? presetOf(p)?.name ?? null : app.design ? 'Your app\'s own' : null; }
      case 'integrate': return builtIn ? 'Built in' : null;
      case 'try': { const good = Object.values(verdicts).filter((v) => v === 'good').length; return good ? `${good} work` : null; }
      default: return null;
    }
  };

  const body = (id: string) => {
    switch (id) {
      case 'read': return (
        <>
          <p className="lead">{skill ? <>{kind ? <strong>{kind}</strong> : 'Your app'} · {skill.acts.length} features · {skill.map.filter((n) => n.kind === 'screen').length} screens</> : 'Entoli reads your code and maps every feature.'} <Info>Read-only: Entoli downloads your repository, finds its screens, buttons and forms, and where each one lives in the code. Nothing is changed.</Info></p>
          <div className="row-actions">
            {app.repo ? <form action={startAnalysisAction.bind(null, app.id)}><input type="hidden" name="back" value="studio" /><Submit className={`btn ${skill ? '' : 'primary'}`} pending="Reading…" disabled={running}>{running ? 'Reading…' : skill ? 'Read again' : 'Read my code'}</Submit></form> : <a className="btn primary" href={`${base}/map`}>Connect a repository</a>}
            {skill ? <a className="btn ghost" href={`${base}/map`}>See the map</a> : null}
          </div>
          {running ? <Refresh everyMs={2500} /> : null}
        </>
      );
      case 'interview': return <Interview appId={app.id} initial={iv ? { question: currentQuestion(iv), context: iv.context, category: iv.classification.label, categoryId: iv.classification.category, turns: iv.turns.slice(-8) } : null} />;
      case 'style': return (
        <>
          <p className="lead">{app.design ? 'Entoli uses your colours, fonts and corners.' : 'Make Entoli look like part of your app.'} <Info>Entoli reads your CSS, Tailwind or theme files (and your running app, if the sandbox is up). Then say "rounder" or "make the accent blue" to adjust.</Info></p>
          <div className="row-actions">
            <form action={extractDesignAction.bind(null, app.id)}><input type="hidden" name="back" value="studio" /><Submit className="btn primary" pending="Reading your style…" disabled={!app.repo}>Use my app&apos;s style</Submit></form>
            <span className="muted">or pick one:</span>
            {PRESETS.map((p) => (
              <form key={p.id} action={applyPresetAction.bind(null, app.id, p.id)}><input type="hidden" name="back" value="studio" />
                <Submit className={`chip-btn${(app.design as { preset?: string } | null)?.preset === p.id ? ' on' : ''}`} title={p.hint}><i style={{ background: p.tokens.colors?.accent, outline: `3px solid ${p.tokens.colors?.background}` }} />{p.name}</Submit>
              </form>
            ))}
            <a className="btn ghost small" href={`${base}/design`}>Adjust</a>
          </div>
        </>
      );
      case 'integrate': return builtIn ? (
        <>
          <p className="lead">Built in already. <Info>Entoli wrote this project with its voice menus wired from the first file. Your coding agent builds the features through Entoli's guardrails; every feature you add to the skill appears in the menus.</Info></p>
          <div className="row-actions"><a className="btn primary" href={`${base}/keys`}>Use my coding agent</a><a className="btn ghost" href={`${base}/project`}>See the files</a></div>
        </>
      ) : (
        <>
          <p className="lead">Wire each feature, one by one. <Info>Entoli prepares the change for each feature, or your own coding agent (Claude Code, Cursor) does it through Entoli's guardrails. Nothing changes without your yes.</Info></p>
          <div className="row-actions"><a className="btn primary" href={`${base}/integrate`}>Prepare changes</a><a className="btn ghost" href={`${base}/keys`}>Use my coding agent</a></div>
        </>
      );
      case 'try': return skill
        ? <PhonePreview appId={app.id} skill={skill} appUrl={sbx?.status === 'ready' ? sbx.url : null} verdicts={verdicts} wanted={progress.feedbackNeeded} />
        : <p className="lead">Read your app first.</p>;
      default: return builtIn ? (
        <>
          <p className="lead">Take it with you. <Info>The download holds the whole project: its code, the skill and the Entoli bar. Push it to a new repository, then connect that repository here to ship further changes as pull requests.</Info></p>
          <div className="row-actions"><a className="btn primary" href={`/api/apps/${app.id}/export`}>Download the project</a><a className="btn ghost" href={`${base}/project`}>See the files</a></div>
        </>
      ) : (
        <>
          <p className="lead">Entoli pushes to its own branch, then you approve. <Info>Entoli pushes to a branch named entoli/… in your repository, as the Entoli GitHub App (its name and logo), never to your main branch, and opens a pull request. It lands in your code base only when you approve it.</Info></p>
          <div className="row-actions"><a className="btn primary" href={`${base}/integrate`}>Review and ship</a><a className="btn ghost" href={`/api/apps/${app.id}/export`}>Download instead</a></div>
        </>
      );
    }
  };

  return (
    <div className="stack studio">
      {sp.error ? <p className="notice err" role="alert">{sp.error}</p> : null}
      <section className="progress-card" aria-label="Integration progress">
        <div className="progress-head">
          <span className="big-num mono">{progress.percent}%</span>
          <div className="meter big" role="progressbar" aria-valuenow={progress.percent} aria-valuemin={0} aria-valuemax={100} aria-label="Integration progress"><i style={{ width: `${progress.percent}%` }} /></div>
          <span className="pill" title={levelOf(app.level).short}>{shortLabel(app.level, app.voice)}</span>
          <Info label="About this bar">It fills as Entoli reads, learns and integrates your app. The last part is yours: it reaches 100% only once you have tried the menus and said they work{app.level === 'L2' ? ' (every feature, on Layers 2 and 3)' : ''}.</Info>
        </div>
      </section>

      <ol className="steps-list">
        {STEPS.map((s, i) => {
          const isOpen = s.id === open.id;
          const m = mark(s.stage);
          return (
            <li key={s.id} className={`step-row ${m}${isOpen ? ' open' : ''}`}>
              <a className="step-link" href={`?step=${s.id}`} aria-current={isOpen ? 'step' : undefined}>
                <span className={`step-n ${m}`}>{m === 'done' ? '✓' : i + 1}</span>
                <span className="step-title">{s.title}</span>
                {!isOpen && m === 'part' ? <span className="muted step-state">in progress</span> : !isOpen && m === 'done' && summary(s.id) ? <span className="muted step-state">{summary(s.id)}</span> : null}
              </a>
              {isOpen ? <div className="step-body">{body(s.id)}</div> : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
