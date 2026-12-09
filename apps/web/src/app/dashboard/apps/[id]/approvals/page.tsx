import { loadApp } from '@/lib/app-page';
import { listApprovals } from '@/lib/approvals';
import { decideApprovalAction } from '../../../actions';
import { Submit } from '@/components/Submit';
import { Info } from '@/components/Info';
import { BriefSchedule } from './BriefSchedule';

export const metadata = { title: 'Approvals' };

export default async function ApprovalsPage({ params }: { params: Promise<{ id: string }> }) {
  const { app, db } = await loadApp(params);
  const [pending, decided] = await Promise.all([listApprovals(db, app.id, 'pending'), listApprovals(db, app.id, ['approved', 'declined', 'done', 'closed'])]);
  return (
    <div className="stack">
      <p className="lead" style={{ margin: 0 }}>Requests waiting for a yes. <Info label="About approvals">When a feature needs someone&apos;s yes (set on the Map: &ldquo;whose yes&rdquo;), a request from anyone else lands here. Your yes sends it back to the app, which runs it the next time it checks, each step checked again against the app&apos;s own features. Nothing runs on Entoli&apos;s side.</Info></p>
      {pending.length === 0 ? <div className="empty">Nothing waiting.</div> : (
        <ul className="setup-list">
          {pending.map((r) => (
            <li key={r.id} className="setup-item warn approval">
              <span className="pill">{r.by ?? 'someone'}</span>
              <div className="stack" style={{ gap: 6 }}>
                <strong>{r.summary}</strong>
                {r.said ? <span className="muted" style={{ fontSize: 14 }}>“{r.said}” · for {r.approvers.join(' or ')}</span> : null}
                <div className="row-actions">
                  <form action={decideApprovalAction.bind(null, app.id, r.id, true)}><Submit className="btn primary small" pending="Saying yes…">Yes</Submit></form>
                  <form action={decideApprovalAction.bind(null, app.id, r.id, false)}><Submit className="btn small" pending="Declining…">No</Submit></form>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <section className="stack" style={{ gap: 8 }}>
        <h2 style={{ margin: 0, fontSize: 18 }}>Daily brief <Info label="About briefs">Once a day, at the hour you choose, Entoli fetches a short list of facts from your app (JSON: {'{'} &quot;facts&quot;: [&quot;3 chores are overdue&quot;] {'}'}) and the AI writes a brief that proposes your app&apos;s own features, like &ldquo;Three chores are overdue. Shall I move them to tomorrow?&rdquo; The app shows it with pickUpBrief(), and nothing runs without a yes. Your app can also send facts at any time to /api/briefs. Layer 2 and 3 apps only; each brief costs tokens like a voice turn.</Info></h2>
        <BriefSchedule appId={app.id} url={app.briefUrl} hour={app.briefHour} />
      </section>
      {decided.length ? <details><summary className="muted">Decided ({decided.length})</summary><ul className="ledger">{decided.slice(0, 20).map((r) => <li key={r.id}><span>{r.summary}</span><span className="muted">{r.status === 'declined' || r.status === 'closed' ? 'no' : r.status === 'approved' ? 'yes · not picked up yet' : 'yes'}</span></li>)}</ul></details> : null}
    </div>
  );
}
