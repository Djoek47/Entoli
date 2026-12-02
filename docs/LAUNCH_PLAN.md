# Launch plan: one finished path, testable by an admin today

The product in one line: **sign in → pay → connect your code (or start from an idea) → Entoli learns it and interviews you by voice until it understands your app → it builds the voice menus → you preview them on a phone → Entoli pushes the result to its own branch in your repo → you approve → it lands in your code base.**

## The path, step by step (what the user sees)

| # | Step | What happens | Where |
|---|---|---|---|
| 1 | Sign in | GitHub sign-in | `/login` |
| 2 | Pay | One subscription (Stripe Checkout). Paying grants a fixed amount of **tokens** every billing period; unused tokens stay on the account. Top-up packs for more. Until paid, the dashboard shows the paywall, nothing else. | `/dashboard/billing` |
| 3 | New app | Two ways: **I have an app** (connect GitHub) or **I have an idea** (describe it). Choose the **integration level** right away: Layer 1 (device only, no AI cost) or Layer 2 (Entoli's AI answers). | `/dashboard` |
| 4 | Learn | Entoli reads the code read-only: what kind of app it is, its screens, its buttons and forms, where each lives. | app → Build |
| 5 | Interview (voice first) | Always-on voice: Entoli asks, you answer out loud (typing works too). Questions come from **your** code: "I found a Delete button in Notes. What does it delete, and can people undo it?". A **context bar** fills as Entoli understands more, and stops at 99%: there is always something more to learn. | app → Build |
| 6 | Map and knowledge | The answers become the map, the features with their contract (undoable? affects others?), and what the app can and cannot do. | app → Map / Knowledge |
| 7 | Build and preview | Entoli prepares the changes (or your own coding agent does, through the guardrails). The result runs in a sandbox, shown **inside a phone frame**, clearly labelled as a preview simulation. | app → Preview |
| 8 | Ship | Entoli pushes to **its own branch** (`entoli/…`) in your repo, as the Entoli GitHub App (its name and logo on the commits), never to your main branch, and opens a pull request. | app → Ship |
| 9 | Approve | You approve in Entoli; it merges the pull request into your code base. | app → Ship |

## Tokens (what is charged)

Tokens are the one currency. Every action that costs us money spends tokens, shown before and after:

| Action | Tokens |
|---|---|
| Analyze a repository (static) | 10 |
| Analyze with the model review | 50 |
| One interview turn (question + understanding the answer) | 5 |
| One minute of live voice | 10 |
| Start a sandbox | 25 |
| Prepare the integration (per changed file) | 20 |
| Layer 2 answers in the developer's live app | 1 per 10 answers |

The subscription ($299 a month, Layer 1 or Layer 2 per app) grants **120,000 tokens a month**; packs add 10,000. Numbers live in `lib/credits.ts` so they can be tuned without touching anything else. Static, free things (looking at the map, editing the skill by hand) never cost tokens.

## Admin testing today

- `ADMIN_LOGINS` (comma-separated GitHub logins): admins skip the paywall, have unlimited tokens, and get `/dashboard/admin` to grant tokens to anyone (for testers).
- Without Stripe configured, the paywall says billing is not set up and lets admins in; others wait.

## Database

Works with **Supabase** or Neon: any Postgres `DATABASE_URL`. Neon URLs use Neon's HTTP driver; every other URL (Supabase pooler, plain Postgres) uses `postgres`. Migrations: `pnpm --filter @entoli/web db:migrate`.

## The website

One page, finished: the name and **ἐντολή** (kept), one sentence, the path in four steps (Connect · Interview · Preview · Ship), one price, one button. The long exploratory page stays available at `/classic` until removed.

## Order of work

1. Database driver for Supabase/Postgres. 2. Tokens: ledger, spend, Stripe subscription + packs, paywall, admin. 3. Integration level at creation. 4. Interview engine + context bar + voice page. 5. Phone-frame preview. 6. Ship: branch as Entoli, approve-and-merge. 7. Landing page. 8. End-to-end browser test of the whole path as admin.

Each step: tests, browser check, `STATUS.md`, commit, push.
