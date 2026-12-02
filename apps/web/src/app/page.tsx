import { Logo } from '@/components/Logo';
import { GRANTS, hasAccess, isAdmin, subscribed, tierList } from '@/lib/credits';
import { optionalUser } from '@/lib/session';
import { SiteBar } from './SiteBar';
import { TourButton } from '@/components/Tour';
import { ThemeToggle } from '@/components/ThemeToggle';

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
  const tierRows = await tierList();
  const cta = user ? { href: '/dashboard', label: 'Open the dashboard' } : { href: '/login', label: 'Get started' };
  return (
    <div className="lp">
      <header className="lp-top"><div className="wrap">
        <Logo />
        <nav className="lp-nav" aria-label="Sections"><a href="#how">How it works</a><a href="#layers">Layers</a><a href="#pricing">Pricing</a><a href="/about">About</a><a href="/docs">Docs</a></nav>
        <ThemeToggle />
        <a className="btn primary small" href={cta.href}>{user ? 'Dashboard' : 'Sign in'}</a>
      </div></header>

      <main>
        <section className="lp-hero"><div className="wrap lp-hero-grid">
          <div>
            <a className="lp-greek" href="/about"><span lang="el">ἐντολή</span> <span>· a command</span></a>
            <h1>Your app, by voice.</h1>
            <p className="lp-sub">Entoli learns your app, asks you about it, and ships voice menus into your code.</p>
            <div className="lp-cta"><a className="btn primary" href={cta.href}>{cta.label}</a><TourButton tour="site">Let Entoli show you</TourButton></div>
            <p className="lp-works">Works with React, Next.js, Vue, Svelte, Angular and plain HTML. Or start from an idea.</p>
          </div>
          <div className="lp-phone" aria-hidden="true">
            <div className="lp-phone-screen">
              <div className="lp-bubble me a1">Book Maya for Friday at 3pm</div>
              <div className="lp-bubble card a2"><strong>Book Maya</strong><span>Friday · 15:00</span><em>Say yes to confirm</em></div>
              <div className="lp-bubble me a3">Yes</div>
              <div className="lp-bubble done a4">✓ Booked · Undo</div>
              <div className="lp-bar"><span className="mk"><i /><i /><i /></span><span className="lp-bar-t">Listening…</span></div>
            </div>
          </div>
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
          <div className="lp-interview" aria-hidden="true">
            <div className="lp-iv-head"><strong>Understanding</strong><span className="mono">72%</span><span className="pill">Booking</span></div>
            <div className="meter big"><i style={{ width: '72%' }} /></div>
            <span className="kicker">Entoli asks</span>
            <p>Can a booking be cancelled at the last minute, or is there a cut-off?</p>
            <div className="lp-iv-answer"><span className="mk"><i /><i /><i /></span>“Two hours before, no later.”</div>
          </div>
        </div></section>

        <section id="safe" className="lp-sec"><div className="wrap">
          <h2>Safe by design</h2>
          <div className="lp-three">
            <div className="lp-mini"><strong>It asks first</strong><span>Anything that pays, sends or deletes waits for a yes.</span></div>
            <div className="lp-mini"><strong>It can be undone</strong><span>Small changes run after a visible pause, with Undo.</span></div>
            <div className="lp-mini"><strong>Your code, your yes</strong><span>Every change is a diff you approve, on its own branch.</span></div>
          </div>
          <p className="lp-note">Integrate with your own coding agent (Claude Code, Cursor) inside Entoli&apos;s guardrails, or let Entoli prepare each change.</p>
        </div></section>

        <section id="pricing" className="lp-sec alt"><div className="wrap">
          <h2>Pricing</h2>
          <div className="tiers">
            {tierRows.map((t) => (
              <div key={t.id} className={`tier${t.id === 'entoli' ? ' featured' : ''}`}>
                <strong>{t.name}</strong>
                <div><span className="tier-price">{t.price}</span> <span className="muted">{t.per}</span></div>
                <span className="tier-tokens">{t.tokens}</span>
                <ul>{t.points.map((pt) => <li key={pt}>{pt}</li>)}</ul>
                <a className={`btn ${t.id === 'entoli' ? 'primary' : ''}`} href={t.id === 'teams' ? (user ? '/dashboard/billing' : '/login') : cta.href}>{t.id === 'teams' ? 'Talk to us' : 'Subscribe'}</a>
              </div>
            ))}
          </div>
          <p className="lp-note">Tokens pay for what costs money to run: reading code, interview turns, live voice, sandboxes. Unused tokens stay yours. More anytime: {GRANTS.pack.toLocaleString('en-US')} tokens for ${PACK}.</p>
        </div></section>
        <section className="lp-end"><div className="wrap">
          <h2>Bring your app.</h2>
          <p className="lp-sub">Connect a repository or describe an idea. Entoli does the rest, and asks you before anything ships.</p>
          <a className="btn lime" href={cta.href}>{cta.label}</a>
        </div></section>
      </main>

      <footer className="foot"><div className="wrap">
        <span>Entoli</span><a href="/about">About</a><a href="/docs">Docs</a><a href="/pricing">Pricing</a><a href="/terms">Terms</a><a href="/privacy">Privacy</a>
      </div></footer>
      {/* Ask Entoli is for people who are signed in: visitors see the site, not the bar. */}
      {user ? <SiteBar member={member} signedIn /> : null}
    </div>
  );
}
