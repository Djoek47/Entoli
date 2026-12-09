import { DocsNav, Page } from '@/components/Page';

export const metadata = { title: 'Layer 3: plans, roles, briefs' };

export default function Layer3() {
  return (
    <Page>
      <div className="kicker" style={{ marginTop: 24 }}>Docs</div>
      <h1>Layer 3: plans, roles and briefs</h1>
      <DocsNav at="/docs/layer3" />
      <p className="lead">On Layer 3 the AI runs the app: one sentence becomes a plan of your own features, someone else&apos;s yes can be required, and the AI can start the conversation. The contract does not change: only declared acts, and nothing risky without a yes.</p>

      <h2>Plans</h2>
      <p>&ldquo;Find a free slot on Friday, then book Maya&rdquo; becomes one card with two steps, under the strictest rule of its steps. A plan the AI made always waits for a yes. The steps run in order, each on its own screen, and stop at the first failure; one Undo takes back every step that ran.</p>
      <pre tabIndex={0}>{`mount({
  el: '#entoli', skill, mode: 'max', key: import.meta.env.VITE_ENTOLI_KEY,
  navigate: (screen) => router.push(screen.path ?? '/'),  // go to each step's screen first
});`}</pre>
      <p>When a step needs a detail from the step before (the slot a lookup found), the AI writes it as <code>&quot;@1.time&quot;</code>; it is checked like any value when the step runs.</p>

      <h2>Roles: a child asks, a parent says yes</h2>
      <p>In the skill (or on the Map, &ldquo;Who&rdquo;), give a feature <code>roles</code>: <code>{'{ "approve": ["parent"] }'}</code>. Tell Entoli who is using the app, from your own sign-in:</p>
      <pre tabIndex={0}>{`const entoli = mount({ el: '#entoli', skill, key, role: user.isParent ? 'parent' : 'child' });`}</pre>
      <p>Only set a role your app has checked: Entoli trusts it. A child&apos;s request shows &ldquo;Ask parent&rdquo;; the yes sends it to Entoli and the card says it is waiting.</p>
      <h3>On the parent&apos;s phone</h3>
      <pre tabIndex={0}>{`await entoli.pendingApprovals();   // the bar lists each request with Yes and No
// or by voice, with one waiting: "yes" / "no"
await entoli.decideApproval(id, true);   // recorded with Entoli; a yes runs here, checked again`}</pre>
      <h3>On the child&apos;s device</h3>
      <pre tabIndex={0}>{`await entoli.syncApprovals();   // when the app opens, or every minute: approved requests run, declined ones are said`}</pre>
      <p>The owner can also decide in the dashboard (the app&apos;s <strong>Approvals</strong> page). Prefer to deliver requests yourself? Pass <code>requestApproval</code> to <code>mount()</code> and call <code>approve(request)</code> on the approver&apos;s device.</p>

      <h2>Briefs: the AI starts the conversation</h2>
      <p>&ldquo;Three chores are overdue. Shall I move them to tomorrow?&rdquo; A brief is a plan that waits for a yes. Three ways to get one:</p>
      <ul>
        <li><strong>From the device</strong>: <code>entoli.briefEvery({'{ hours: 24, facts: () => overdueFacts() }'})</code>.</li>
        <li><strong>From your server</strong>, at any time: <code>POST /api/briefs</code> with your app key and <code>{'{ "facts": ["3 chores are overdue"] }'}</code>.</li>
        <li><strong>On a schedule</strong>: on the app&apos;s Approvals page, set an https address that returns <code>{'{ "facts": [...] }'}</code> and an hour; Entoli fetches it once a day at that hour (public addresses only, 10 seconds, 50 KB).</li>
      </ul>
      <pre tabIndex={0}>{`await entoli.pickUpBrief();   // when the app opens: shows the newest brief once`}</pre>
      <p>Facts are short sentences, never secrets: they are sent to the language model to write the brief. Each brief costs tokens like one voice turn. Layers 2 and 3 only.</p>
    </Page>
  );
}
