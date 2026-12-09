import { DocsNav, Page } from '@/components/Page';
import { sdkSpec } from '@/lib/sdk-spec';

/** npm installs from a package name or a tarball address alike. */
const SDK_INSTALL = /^https?:/.test(sdkSpec()) ? sdkSpec() : '@entoli/sdk';

export const metadata = { title: 'Quickstart' };

export default function Quickstart() {
  return (
    <Page>
      <div className="kicker" style={{ marginTop: 24 }}>Docs</div>
      <h1>Make your app operable by intent in 3 steps</h1>
      <DocsNav at="/docs" />
      <ol className="steps">
        <li>
          <h2 className="sub">Get a skill</h2>
          <p>Connect your repository in the <a href="/dashboard">dashboard</a> and press <strong>Read my code</strong>, or describe an idea. You get <code>entoli.skill.json</code>: the map of your screens, the acts your app can do (each with its blast radius and whether it can be undone) and what it can and can't do. Review it; nothing is published until you say so.</p>
        </li>
        <li>
          <h2 className="sub">Mount the bar</h2>
          <pre tabIndex={0}>{`npm i ${SDK_INSTALL}

import { mount } from '@entoli/sdk';
import skill from './entoli.skill.json';

mount({ el: '#entoli', skill, mode: 'voice', key: import.meta.env.VITE_ENTOLI_KEY });`}</pre>
          <p>Choose how deep in the skill: <code>layer: 'L1'</code> (Menus: some features, answered on the device), <code>'L2'</code> (Deep: the AI is woven in) or <code>'L3'</code> (Full control: the AI runs the app). And how people talk to it: <code>mode: 'text'</code> (Layer 1 only), <code>'voice'</code> (Base: it acts) or <code>'max'</code> (it also speaks back). Layer 1 needs nothing else. For Layers 2 and 3, add your public app key from the dashboard; the AI may only choose among acts your skill declares. Prefer your own AI? Pass <code>resolver</code> to <code>mount()</code>.</p>
          <p>On Layer 3, one sentence can become a plan (&ldquo;find a free slot, then book it&rdquo;): one card, the strictest rule of its steps, then the steps in order. Give <code>navigate</code> so Entoli goes to each step&apos;s screen first; <code>entoli.brief({'{ say, steps }'})</code> (or <code>briefFrom(facts)</code>) lets it start the conversation; &ldquo;undo all of that&rdquo; takes the last thing back. Roles, approvals on a parent&apos;s phone and daily briefs: see <a href="/docs/layer3">Layer 3</a>.</p>
        </li>
        <li>
          <h2 className="sub">Wire each act to the function that already does it</h2>
          <pre tabIndex={0}>{`import { useEntoli } from '@entoli/sdk/react';

useEntoli('note.create', { text: 'freeText' }, ({ text }) => addNote(String(text)), {
  undo: (note) => removeNote(note.id),          // with undo, small things run after a 1.6 s hold
});

useEntoli('settings.email', { email: 'freeText' }, ({ email }) => changeEmail(String(email)), {
  radius: 'external', exact: true, voiceOnly: true, // shows exactly the address; the yes covers only it
});`}</pre>
          <p>Plain JavaScript: <code>defineAct(name, slots, handler, options)</code> works the same way.</p>
          <p><strong>Or let your own coding agent do it.</strong> Add the Entoli MCP server to Claude Code or Cursor (dashboard, Keys tab). Entoli tells your agent what to wire and keeps it inside the lines: it can only touch the files an integration needs, only wire acts you exposed, and never weaken a contract. Everything it writes comes back as a diff you approve; nothing reaches your repository except the pull request.</p>
          <p><strong>Or don't write it yourself.</strong> Download the skill for Claude Code, Cursor or AGENTS.md (Skill tab) and ask your agent to integrate it. Or connect GitHub and speak to the dashboard: “integrate new note and search, by voice”, “approve all”, “open the pull request”.</p>
        </li>
      </ol>
      <h2>Check it</h2>
      <p>In the dashboard, <strong>Sandbox → Test the menus</strong> runs your app, isolated, and types every feature&apos;s phrase into the bar; <strong>Tests → Run the walk</strong> checks a preview of yours. A real browser walks the map and reports coverage and anything broken.</p>
      <h2>Try it first</h2>
      <p>The <code>examples/notes-app</code> demo (Fieldnotes) is fully wired: new note, search, tag, delete, theme, font size, and an email change that is voice only and shows exactly what will run.</p>
    </Page>
  );
}
