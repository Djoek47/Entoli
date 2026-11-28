import { desc, eq } from 'drizzle-orm';
import { feedback } from '@/db/schema';
import { loadApp } from '@/lib/app-page';
import { latestPlan, listAnalyses } from '@/lib/analysis';
import { getInterview } from '@/lib/interview-store';
import { currentQuestion } from '@/lib/interview';
import { progressOf } from '@/lib/progress';
import { latestSandbox } from '@/lib/sandbox-boot';
import { Submit } from '@/components/Submit';
import { extractDesignAction, startAnalysisAction } from '../../../actions';
import { Refresh } from '../analyze/Refresh';
import { Interview } from './Interview';
import { PhonePreview } from './PhonePreview';

export const metadata = { title: 'Studio' };
export const maxDuration = 300;

export default async function StudioPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { app, db, skill } = await loadApp(params);
  const sp = await searchParams;
  const base = `/dashboard/apps/${app.id}`;
  const [progress, runs, plan, iv, [sbx], fb] = await Promise.all([
    progressOf(db, app), listAnalyses(db, app.id, 1), latestPlan(db, app.id), getInterview(db, app.id), latestSandbox(db, app.id),
    db.select({ act: feedback.act, verdict: feedback.verdict }).from(feedback).where(eq(feedback.appId, app.id)).orderBy(desc(feedback.createdAt)),
  ]);
  const running = runs[0]?.status === 'queued' || runs[0]?.status === 'running';
  const verdicts: Record<string, 'good' | 'fix'> = {};
  for (const f of fb) if (!(f.act in verdicts)) verdicts[f.act] = f.verdict;
  const stage = (id: string) => progress.stages.find((s) => s.id === id)!;
  const mark = (id: string) => (stage(id).done >= 1 ? 'done' : stage(id).done > 0 ? 'part' : 'todo');
  const kind = (plan?.profile as { label?: string } | undefined)?.label;

  return (
    <div className="stack studio">
      {sp.error ? <p className="notice err" role="alert">{sp.error}</p> : null}
      <section className="card progress-card" aria-label="Integration progress">
        <div className="progress-head">
          <strong>Integration</strong>
          <span className="mono big-num">{progress.percent}%</span>
          <span className="pill">{app.level === 'L2' ? 'Layer 2 · AI answers' : 'Layer 1 · menus answer'}</span>
        </div>
        <div className="meter big" role="progressbar" aria-valuenow={progress.percent} aria-valuemin={0} aria-valuemax={100} aria-label="Integration progress"><i style={{ width: `${progress.percent}%` }} /></div>
        <ol className="stages">{progress.stages.map((s) => <li key={s.id} className={mark(s.id)}><span aria-hidden="true">{mark(s.id) === 'done' ? '✓' : mark(s.id) === 'part' ? '◐' : '○'}</span> {s.label}</li>)}</ol>
        {progress.percent === 99 ? <p className="muted" style={{ margin: 0, fontSize: 13 }}>The last 1% is yours: try the menus below and say which ones work.</p> : null}
      </section>

      <section className="card stack step" aria-labelledby="s1">
        <h2 id="s1" className="step-h"><span className={`step-n ${mark('read')}`}>1</span> Read and map your app</h2>
        {skill ? (
          <p style={{ margin: 0 }}>{kind ? <><strong>{kind}</strong> · </> : null}{skill.map.filter((n) => n.kind === 'screen').length} screens · {skill.acts.length} features mapped. <a href={`${base}/map`}>See the map</a></p>
        ) : <p style={{ margin: 0 }}>Entoli reads your code (read-only) and maps every screen and every feature people can use.</p>}
        {app.repo ? (
          <form action={startAnalysisAction.bind(null, app.id)}><input type="hidden" name="back" value="studio" /><Submit className={`btn ${skill ? '' : 'primary'}`} pending="Reading your code…" disabled={running}>{running ? 'Reading…' : skill ? 'Read it again' : 'Read my code'}</Submit></form>
        ) : !skill ? <p className="muted" style={{ margin: 0 }}>Connect a repository first (Map tab).</p> : null}
        {running ? <Refresh everyMs={2500} /> : null}
      </section>

      <section className="card stack step" aria-labelledby="s2">
        <h2 id="s2" className="step-h"><span className={`step-n ${mark('interview')}`}>2</span> Tell Entoli about it</h2>
        <Interview appId={app.id} initial={iv ? { question: currentQuestion(iv), context: iv.context, category: iv.classification.label, turns: iv.turns.slice(-8) } : null} />
      </section>

      <section className="card stack step" aria-labelledby="s3">
        <h2 id="s3" className="step-h"><span className={`step-n ${mark('style')}`}>3</span> Make it look like your app</h2>
        <p style={{ margin: 0 }}>{app.design ? 'Entoli has your style: colours, fonts, corners. The bar and every card use it.' : 'Entoli reads your colours, fonts and corners from your code, so its bar and cards look like part of your app. You can then say things like "rounder" or "make the accent blue".'}</p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <form action={extractDesignAction.bind(null, app.id)}><input type="hidden" name="back" value="studio" /><Submit className="btn" pending="Reading your style…" disabled={!app.repo}>{app.design ? 'Read my style again' : 'Take my app\'s style'}</Submit></form>
          <a className="btn ghost" href={`${base}/design`}>Adjust it</a>
        </div>
      </section>

      <section className="card stack step" aria-labelledby="s4">
        <h2 id="s4" className="step-h"><span className={`step-n ${mark('integrate')}`}>4</span> Integrate</h2>
        <p style={{ margin: 0 }}>Entoli prepares the changes for each feature, or your own coding agent (Claude Code, Cursor) does it through Entoli's guardrails. Every change waits for your yes. Keep integrating feature by feature.</p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><a className="btn" href={`${base}/integrate`}>Prepare the changes</a><a className="btn ghost" href={`${base}/keys`}>Connect my coding agent</a></div>
      </section>

      <section className="card stack step" aria-labelledby="s5">
        <h2 id="s5" className="step-h"><span className={`step-n ${mark('feedback')}`}>5</span> Try it on a phone, and say what works</h2>
        {skill ? <PhonePreview appId={app.id} skill={skill} appUrl={sbx?.status === 'ready' ? sbx.url : null} verdicts={verdicts} wanted={progress.feedbackNeeded} /> : <p className="muted" style={{ margin: 0 }}>Read your code first: the preview needs the map.</p>}
      </section>

      <section className="card stack step" aria-labelledby="s6">
        <h2 id="s6" className="step-h"><span className="step-n todo">6</span> Ship</h2>
        <p style={{ margin: 0 }}>Entoli pushes to <strong>its own branch</strong> in your repository (<code>entoli/…</code>), as the Entoli GitHub App, never to your main branch, and opens a pull request. You approve it here, and only then does it land in your code base.</p>
        <div><a className="btn" href={`${base}/integrate`}>Review and ship</a></div>
      </section>
    </div>
  );
}
