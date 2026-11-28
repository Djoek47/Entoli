import { Footer, Logo } from '@/components/Logo';
import { authConfigured } from '@/lib/auth';
import { requireUser } from '@/lib/session';
import { signOutAction } from './actions';
import { getDb } from '@/db';
import { balance, isAdmin } from '@/lib/credits';
import { Submit } from '@/components/Submit';

export const dynamic = 'force-dynamic';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const admin = isAdmin(user);
  const tokens = admin ? null : await balance(await getDb(), user.id);
  return (
    <>
      <header className="top"><div className="wrap">
        <Logo href="/dashboard" />
        <nav className="topnav" aria-label="Main">
          <a href="/dashboard" className="muted" style={{ textDecoration: 'none', fontWeight: 600 }}>Apps</a>
          <a href="/dashboard/billing" className="muted" style={{ textDecoration: 'none', fontWeight: 600 }}>Billing</a>
          {admin ? <a href="/dashboard/admin" className="muted" style={{ textDecoration: 'none', fontWeight: 600 }}>Admin</a> : null}
          <a href="/docs" className="muted" style={{ textDecoration: 'none', fontWeight: 600 }}>Docs</a>
        </nav>
        <span className="spacer" />
        <a className="pill tokens" href="/dashboard/billing" title="Your tokens">{tokens === null ? '∞' : tokens.toLocaleString()} tokens</a>
        <span className="who">
          {user.avatarUrl ? <img src={user.avatarUrl} alt="" /> : null}
          <span className="who-name">{user.login}</span>
          {authConfigured ? <form action={signOutAction}><Submit className="btn ghost small">Sign out</Submit></form> : <span className="pill warn">dev mode</span>}
        </span>
      </div></header>
      <main className="wrap">{children}</main>
      <Footer />
    </>
  );
}
