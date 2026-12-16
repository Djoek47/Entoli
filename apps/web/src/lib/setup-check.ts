/**
 * What is set up on this deployment, and what is missing: the owner's go-live checklist.
 *
 * Reads only whether settings exist (and a few shapes), never their values. Ordered the way to go live:
 * people can sign in, their data is kept, they can pay, then what each extra service unlocks.
 */
export type CheckStatus = 'ok' | 'missing' | 'warn' | 'optional';
export type Check = { id: string; title: string; status: CheckStatus; unlocks: string; next: string };

type Env = Record<string, string | undefined>;
const has = (env: Env, k: string) => !!env[k]?.trim();

export function setupChecks(env: Env = process.env): Check[] {
  const prod = env.NODE_ENV === 'production';
  const github = has(env, 'AUTH_GITHUB_ID') && has(env, 'AUTH_GITHUB_SECRET');
  const code = (env.ENTOLI_ADMIN_CODE ?? '').length >= 16;
  const db = env.DATABASE_URL || env.POSTGRES_URL || '';
  const checks: Check[] = [
    {
      id: 'signin', title: 'Sign-in with GitHub',
      status: github ? 'ok' : 'missing',
      unlocks: 'Anyone can sign in. Without it, only you can, with the access code.',
      next: 'GitHub → Settings → Developer settings → OAuth Apps → New. Callback: <your site>/api/auth/callback/github. Set AUTH_GITHUB_ID and AUTH_GITHUB_SECRET.',
    },
    {
      id: 'secret', title: 'Session secret',
      status: has(env, 'AUTH_SECRET') ? 'ok' : prod ? 'missing' : 'warn',
      unlocks: 'Sessions that survive a redeploy and cannot be forged.',
      next: 'Set AUTH_SECRET to a long random value (openssl rand -base64 32).',
    },
    {
      id: 'code', title: 'Admin access code',
      status: code ? (github ? 'warn' : 'ok') : 'optional',
      unlocks: 'Signing in as the admin before GitHub sign-in works.',
      next: code ? (github ? 'GitHub sign-in works: remove ENTOLI_ADMIN_CODE.' : 'Keep it secret; remove it once GitHub sign-in works.') : 'Optional: ENTOLI_ADMIN_CODE (16+ characters) to test before GitHub sign-in.',
    },
    {
      id: 'admins', title: 'Admins',
      status: has(env, 'ADMIN_LOGINS') ? 'ok' : github ? 'missing' : 'optional',
      unlocks: 'Your GitHub account is the admin: unlimited tokens, this page, the Admin tab.',
      next: 'Set ADMIN_LOGINS to your GitHub login (comma-separated for several).',
    },
    {
      id: 'db', title: 'Database',
      status: !db ? (prod ? 'missing' : 'warn') : /pooler\.supabase|neon\.tech|postgres/.test(db) ? 'ok' : 'warn',
      unlocks: 'Accounts, apps and tokens are kept. Without it, data lives in a local file that a serverless deployment loses.',
      next: 'Create a Postgres database (Supabase or Neon), set DATABASE_URL (the Vercel Storage tab does it for Neon) and redeploy: the build creates the tables.',
    },
    {
      id: 'url', title: 'Site address',
      status: has(env, 'APP_URL') || has(env, 'VERCEL_PROJECT_PRODUCTION_URL') ? 'ok' : prod ? 'missing' : 'optional',
      unlocks: 'Links in emails and pull requests, the SDK download for integrated apps, Stripe return pages.',
      next: 'Set APP_URL to your domain, like https://entoli.example.',
    },
    {
      id: 'contact', title: 'Contact address',
      status: has(env, 'CONTACT_EMAIL') ? 'ok' : prod ? 'missing' : 'optional',
      unlocks: 'The address shown in the terms and the privacy policy, for questions and data requests.',
      next: 'Set CONTACT_EMAIL to the address people should write to.',
    },
    {
      id: 'stripe', title: 'Payments (Stripe)',
      status: has(env, 'STRIPE_SECRET_KEY') && has(env, 'STRIPE_WEBHOOK_SECRET') ? 'ok' : has(env, 'STRIPE_SECRET_KEY') ? 'warn' : 'missing',
      unlocks: 'Subscriptions and token packs. Without it, everything is open and nothing is charged.',
      next: has(env, 'STRIPE_SECRET_KEY')
        ? 'Add the webhook: <your site>/api/stripe/webhook, events checkout.session.completed, invoice.paid, customer.subscription.*. Set STRIPE_WEBHOOK_SECRET.'
        : 'Set STRIPE_SECRET_KEY, then run node apps/web/scripts/stripe-setup.mjs once (it creates the prices), and add the webhook (STRIPE_WEBHOOK_SECRET).',
    },
    {
      id: 'claude', title: 'Claude (the model)',
      status: has(env, 'ANTHROPIC_API_KEY') ? 'ok' : 'missing',
      unlocks: 'The deep code review, a smarter interview, skills drafted from an idea, wiring each feature into its file, Layer 2 answers.',
      next: 'Set ANTHROPIC_API_KEY (console.anthropic.com).',
    },
    {
      id: 'githubApp', title: 'GitHub App',
      status: has(env, 'GITHUB_APP_ID') && has(env, 'GITHUB_APP_PRIVATE_KEY') && has(env, 'GITHUB_APP_SLUG') ? 'ok' : 'missing',
      unlocks: 'Private repositories, and shipping: the pull request on an entoli/… branch with the Entoli name and logo, then the merge.',
      next: 'Create a GitHub App (Contents and Pull requests: read and write; Metadata: read). Set GITHUB_APP_ID, GITHUB_APP_SLUG, GITHUB_APP_PRIVATE_KEY.',
    },
    {
      id: 'sandbox', title: 'Sandboxes',
      // In production the sandbox is a Vercel Sandbox: on Vercel it signs in by itself (OIDC); elsewhere it needs a token.
      status: !prod && env.SANDBOX_PROVIDER !== 'vercel' ? 'ok' : has(env, 'VERCEL') || (has(env, 'VERCEL_TOKEN') && has(env, 'VERCEL_PROJECT_ID')) ? 'ok' : 'missing',
      unlocks: 'Running each app, isolated, to test its menus.',
      next: !prod && env.SANDBOX_PROVIDER !== 'vercel' ? 'Local sandboxes run on this machine. Deployed on Vercel, Vercel Sandboxes work without a setting.' : 'Deployed on Vercel: nothing to set. Elsewhere: VERCEL_TOKEN, VERCEL_TEAM_ID and VERCEL_PROJECT_ID.',
    },
    {
      id: 'browser', title: 'Hosted browser for checks',
      status: has(env, 'BROWSER_WS_ENDPOINT') || !prod ? 'ok' : 'optional',
      unlocks: 'The map walk and phrase checks run in a real browser from the dashboard. The phone preview works without it.',
      next: 'Set BROWSER_WS_ENDPOINT to a Playwright-compatible Chromium (Browserbase, Browserless or your own).',
    },
    {
      id: 'voice', title: 'Natural voice (OpenAI)',
      status: has(env, 'OPENAI_API_KEY') ? 'ok' : 'optional',
      unlocks: 'Live voice conversations and a natural speaking voice for members. Without it, the browser\'s own voice is used.',
      next: 'Set OPENAI_API_KEY.',
    },
    {
      id: 'cron', title: 'Hourly usage report',
      status: has(env, 'CRON_SECRET') ? 'ok' : prod && has(env, 'STRIPE_SECRET_KEY') ? 'warn' : 'optional',
      unlocks: 'Metered usage reported to Stripe every hour, and daily briefs written at each app\'s hour.',
      next: 'Set CRON_SECRET (any random value); vercel.json schedules the job.',
    },
  ];
  return checks;
}

/** One number for the header: how many of the must-haves are done. */
export function readiness(checks: Check[]) {
  const must = checks.filter((c) => c.status !== 'optional');
  return { done: must.filter((c) => c.status === 'ok').length, of: must.length, ready: must.every((c) => c.status === 'ok') };
}
