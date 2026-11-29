import { AuthError } from 'next-auth';
import { redirect } from 'next/navigation';
import { Logo } from '@/components/Logo';
import { auth, authConfigured, codeConfigured, githubConfigured, signIn } from '@/lib/auth';
import { Submit } from '@/components/Submit';

export const metadata = { title: 'Sign in' };

async function codeSignIn(form: FormData) {
  'use server';
  try {
    await signIn('code', { code: String(form.get('code') ?? ''), redirectTo: '/dashboard' });
  } catch (e) {
    if (e instanceof AuthError) redirect('/login?error=code');
    throw e; // the redirect to the dashboard
  }
}

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (!authConfigured && process.env.NODE_ENV !== 'production') redirect('/dashboard');
  const s = await auth();
  if (s) redirect('/dashboard');
  const { error } = await searchParams;
  return (
    <main className="center">
      <div className="stack" style={{ maxWidth: 380, width: '100%' }}>
        <div style={{ display: 'flex', justifyContent: 'center' }}><Logo /></div>
        <h1>Bring your app</h1>
        {githubConfigured ? (
          <>
            <p className="muted">Sign in with GitHub. Entoli only reads your profile here; repository access is granted later, per repository, read-only.</p>
            <form action={async () => { 'use server'; await signIn('github', { redirectTo: '/dashboard' }); }}>
              <Submit className="btn primary" style={{ width: '100%' }}>Continue with GitHub</Submit>
            </form>
          </>
        ) : null}
        {codeConfigured && !githubConfigured ? (
          <>
            <p className="muted">Sign-in for everyone opens very soon. <a href="/">See what Entoli does</a> meanwhile.</p>
            <form action={codeSignIn} className="stack card" style={{ marginTop: 4 }} aria-label="Team sign-in">
              <label>Team access code<input name="code" type="password" required autoComplete="current-password" aria-invalid={error === 'code'} /></label>
              {error === 'code' ? <p className="field-err" role="alert">That code is not right.</p> : null}
              <Submit className="btn primary" style={{ width: '100%' }} pending="Checking…">Sign in</Submit>
            </form>
          </>
        ) : codeConfigured ? (
          <details open={!!error} className="code-signin">
            <summary className="muted">Team access code</summary>
            <form action={codeSignIn} className="stack" style={{ marginTop: 10 }}>
              <label>Access code<input name="code" type="password" required autoComplete="current-password" aria-invalid={error === 'code'} /></label>
              {error === 'code' ? <p className="field-err" role="alert">That code is not right.</p> : null}
              <Submit className="btn" style={{ width: '100%' }} pending="Checking…">Sign in</Submit>
            </form>
          </details>
        ) : null}
        {!authConfigured ? (
          <p className="notice err">Sign-in is not set up on this deployment. Set AUTH_GITHUB_ID and AUTH_GITHUB_SECRET, or ENTOLI_ADMIN_CODE (16+ characters) to test as the admin.</p>
        ) : null}
        <p className="muted" style={{ fontSize: 13 }}>By continuing you agree to the <a href="/terms">terms</a> and <a href="/privacy">privacy policy</a>.</p>
      </div>
    </main>
  );
}
