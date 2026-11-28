import { Logo } from '@/components/Logo';
import { GRANTS, hasAccess, isAdmin, subscribed } from '@/lib/credits';
import { optionalUser } from '@/lib/session';
import { SiteBar } from './SiteBar';
import { TourButton } from '@/components/Tour';

export const dynamic = 'force-dynamic';

const PRICE = Number(process.env.ENTOLI_PRICE_CENTS ?? 4900) / 100;
const PACK = Number(process.env.ENTOLI_PACK_CENTS ?? 2500) / 100;

const STEPS = [
  { n: '01', t: 'Connect', d: 'Your GitHub repository, or just an idea.' },
  { n: '02', t: 'Interview', d: 'Entoli reads your code, then asks you about it. Out loud.' },
  { n: '03', t: 'Try', d: 'Your voice menus, on a phone, in your style.' },
  { n: '04', t: 'Ship', d: 'Entoli pushes to its own branch. You approve.' },
];

export default async function Home() {
  const user = await optionalUser().catch(() => null);
  const member = !!user && (isAdmin(user) || subscribed(user) || hasAccess(user));
  const cta = user ? { href: '/dashboard', label: 'Open the dashboard' } : { href: '/login', label: 'Get started' };
  return (
    <div className="lp">
      <header className="lp-top"><div className="wrap">
        <Logo />
        <nav className="lp-nav" aria-label="Sections"><a href="#how">How it works</a><a href="#layers">Layers</a><a href="#pricing">Pricing</a><a href="/docs">Docs</a></nav>
        <a className="btn primary small" href={cta.href}>{user ? 'Dashboard' : 'Sign in'}</a>
      </div></header>

      <main>
        <section className="lp-hero"><div className="wrap">
          <p className="lp-greek" lang="el">ἐντολή <span>· a command</span></p>
          <h1>Your app, by voice.</h1>
          <p className="lp-sub">Entoli learns your app, asks you about it, and ships voice menus into your code.</p>
          <div className="lp-cta"><a className="btn primary" href={cta.href}>{cta.label}</a><TourButton tour="site">Let Entoli show you</TourButton></div>
        </div></section>

        <section id="how" className="lp-sec"><div className="wrap">
          <h2>How it works</h2>
          <ol className="lp-steps">{STEPS.map((s) => <li key={s.n}><span className="lp-n">{s.n}</span><strong>{s.t}</strong><span>{s.d}</span></li>)}</ol>
        </div></section>

        <section id="modes" className="lp-sec alt"><div className="wrap">
          <h2>Text or voice</h2>
          <div className="lp-two">
            <div className="lp-card"><span className="lp-tag">Text mode</span><p>People <strong>type</strong> what they want into one bar: “move my 3pm to Friday”.</p><p className="muted">Quiet places, desks, keyboards.</p></div>
            <div className="lp-card voice"><span className="lp-tag">Voice mode</span><p>People <strong>say</strong> it, and Entoli can answer out loud.</p><p className="muted">Hands busy, on the move, accessibility.</p></div>
          </div>
          <p className="lp-note">Same features, same safety: anything that changes something shows what it will do, and asks first when it matters.</p>
        </div></section>

        <section id="layers" className="lp-sec"><div className="wrap">
          <h2>Two depths</h2>
          <div className="lp-two">
            <div className="lp-card"><span className="lp-tag">Layer 1 · Menus</span><p>The device matches what people say to your features.</p><p className="muted">No AI at runtime. Free to run.</p></div>
            <div className="lp-card voice"><span className="lp-tag">Layer 2 · AI</span><p>Entoli understands whole sentences and answers questions about your app.</p><p className="muted">Deeper. Uses more tokens.</p></div>
          </div>
        </div></section>

        <section id="studio" className="lp-sec alt"><div className="wrap lp-split">
          <div>
            <h2>The Studio</h2>
            <ul className="lp-list">
              <li>A short interview, spoken or typed, specific to your kind of app.</li>
              <li>A bar that fills as Entoli understands your app.</li>
              <li>Your menus on a phone. Say which ones work.</li>
            </ul>
          </div>
          <div className="lp-phone" aria-hidden="true">
            <div className="lp-phone-screen">
              <div className="lp-bubble me">Book Maya for Friday at 3</div>
              <div className="lp-bubble">Book Maya · Friday 15:00. Say yes to confirm.</div>
              <div className="lp-bar"><span className="mk"><i /><i /><i /></span>Listening…</div>
            </div>
          </div>
        </div></section>

        <section id="integrate" className="lp-sec"><div className="wrap">
          <h2>Integrate, your way</h2>
          <div className="lp-three">
            <div className="lp-mini"><strong>Your agent</strong><span>Claude Code or Cursor, inside Entoli&apos;s guardrails.</span></div>
            <div className="lp-mini"><strong>Or Entoli</strong><span>Prepares each change for you.</span></div>
            <div className="lp-mini"><strong>You approve</strong><span>Pushed to its own branch, never your main one.</span></div>
          </div>
        </div></section>

        <section id="pricing" className="lp-sec alt"><div className="wrap">
          <h2>Pricing</h2>
          <div className="lp-price">
            <div><span className="lp-amount">${PRICE}</span><span className="muted"> / month</span></div>
            <p><strong>{GRANTS.subscription.toLocaleString()} tokens</strong> every month. Unused tokens stay yours.</p>
            <p className="muted">More anytime: {GRANTS.pack.toLocaleString()} tokens for ${PACK}.</p>
            <a className="btn primary" href={cta.href}>{cta.label}</a>
          </div>
          <p className="lp-note">Tokens pay for what costs money to run: reading code, interview turns, live voice, sandboxes. Browsing and editing are free.</p>
        </div></section>

        <section id="brand" className="lp-sec"><div className="wrap lp-brand">
          <div className="lp-mark" aria-hidden="true"><span>{'>'}</span><i /><i /><i /></div>
          <div>
            <p className="lp-greek" lang="el">ἐντολή</p>
            <p className="muted">Greek for “a command”. The chevron is the command line; the bars are a voice. Lime is only for voice and action.</p>
            <div className="lp-swatches" aria-label="Brand colours"><span style={{ background: '#0E0F0C' }} title="Ink" /><span style={{ background: '#FAFAF7' }} title="Paper" /><span style={{ background: '#A6E01C' }} title="Voice lime" /></div>
          </div>
        </div></section>
      </main>

      <footer className="foot"><div className="wrap">
        <span>Entoli</span><a href="/docs">Docs</a><a href="/pricing">Pricing</a><a href="/terms">Terms</a><a href="/privacy">Privacy</a>
      </div></footer>
      <SiteBar member={member} signedIn={!!user} />
    </div>
  );
}
