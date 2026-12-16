# Deploy to Vercel with entoli.dev

About 15 minutes. Everything here is clicks in the Vercel and GitHub dashboards plus one command. Nothing in the code has to change.

## 1. Import the project (Vercel dashboard)

1. **Add New → Project → Import** `Djoek47/Entoli`.
2. **Root Directory: `apps/web`**. Leave the rest of the build settings alone: `apps/web/vercel.json` already sets the framework, `pnpm install --frozen-lockfile`, `pnpm run build` (which builds the SDK, analyzer, design and tester packages first) and the hourly usage cron.
3. **Production branch:** the branch with this work (`claude/youthful-dirac-zq47g0`, or `main` once it is merged). Settings → Git → Production Branch.

## 2. Environment variables (Settings → Environment Variables, Production + Preview)

Enough for the site and dashboard to run:

| Variable | Where it comes from |
|---|---|
| `DATABASE_URL` | **Supabase**: Project Settings → Database → Connection string (URI). Or Neon from the Vercel Marketplace. Any Postgres works. |
| `ADMIN_LOGINS` | your GitHub login: you skip the paywall, have unlimited tokens, and get `/dashboard/admin` to give testers access and tokens |
| `AUTH_SECRET` | `openssl rand -base64 32` |
| `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET` | github.com/settings/developers → New OAuth App. Homepage `https://entoli.dev`, callback `https://entoli.dev/api/auth/callback/github` |
| `APP_URL` | `https://entoli.dev` |
| `CRON_SECRET` | any long random string (`openssl rand -hex 32`) |

Add later, when you have the accounts (each feature says plainly that it is not configured until then):

| Variable | Unlocks |
|---|---|
| `ANTHROPIC_API_KEY` | Claude review of analyses, Layer 2 answers, drafting a skill from a description |
| `GITHUB_APP_ID`, `GITHUB_APP_SLUG`, `GITHUB_APP_PRIVATE_KEY` | private repos and the integration pull request |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | paid plans (run `node apps/web/scripts/stripe-setup.mjs` once per mode) |
| `OPENAI_API_KEY` | always-on live voice |
| `BROWSER_WS_ENDPOINT` | the map walk and phrase checks from the dashboard |

The test sandbox uses Vercel Sandbox and needs no key on Vercel (OIDC).

## 3. The domain (Settings → Domains)

1. Add `entoli.dev`, then `www.entoli.dev` (set it to redirect to `entoli.dev`).
2. If the domain was **bought at Vercel**, it is done. If it was bought **elsewhere**, either:
   - change the nameservers at your registrar to `ns1.vercel-dns.com` and `ns2.vercel-dns.com` (simplest), or
   - keep your DNS and add the records Vercel shows: an **A** record for `entoli.dev` → `76.76.21.21`, and a **CNAME** for `www` → `cname.vercel-dns.com`.
   `.dev` is HTTPS-only (HSTS preloaded); Vercel issues the certificate automatically once DNS points at it.

## 4. Create the tables

Nothing to run: on Vercel, every build applies new migrations first (`scripts/migrate-on-deploy.mjs`, using `DATABASE_URL_UNPOOLED` when the Neon integration sets it). The free way to get the database: the project's **Storage** tab → **Create database** → **Neon** (free plan) → connect it to this project; it sets `DATABASE_URL`. Then redeploy.

By hand, if you ever need to:

```bash
DATABASE_URL='<the database URL>' pnpm --filter @entoli/web db:migrate
```

## 5. Deploy and check

Push (or press **Redeploy**). Then, with the same variables in your shell:

```bash
APP_URL=https://entoli.dev pnpm --filter @entoli/web smoke
```

Every line should be PASS or SKIP (SKIP = that key is not set yet). `https://entoli.dev/api/health` answers `{"ok":true}` when the deployment is up.

## If something fails

- **Build fails installing:** make sure Root Directory is `apps/web` and that "Include files outside the root directory" is on (Settings → Build; it is on by default). The packages under `packages/` are part of the build.
- **"DATABASE_URL is not set"** at runtime: the variable is missing for that environment (Production vs Preview).
- **Sign-in loops back:** the OAuth callback URL must be exactly `https://entoli.dev/api/auth/callback/github`, and `AUTH_SECRET` must be set.
- **The domain shows "Invalid configuration":** DNS has not reached Vercel yet; nameserver changes can take a few hours.
