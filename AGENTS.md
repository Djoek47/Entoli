# Working on Entoli (for coding agents)

Entoli makes web apps operable by intent, typed or spoken. A developer connects an app (or an idea); Entoli reads the code, interviews the owner, builds voice menus in the app's style, lets them try the menus on a phone, and ships the change to its own branch for approval.

## Map of the repository

| Path | What it is |
|---|---|
| `packages/sdk` | The bar people use inside an app: `mount`, `useEntoli`, `defineAct`, the on-device matcher, the commit contract (what runs at once, what asks first), live voice. Browser bundle: `dist/entoli.min.js`. |
| `packages/analyzer` | Reads a repository: what kind of app it is (`inspect`), screens, controls, a drafted skill. CLI: `entoli inspect|analyze <path>`. |
| `packages/design`, `packages/tester` | Style tokens (extract, merge, tweak); the map walk and phrase checks in a real browser. |
| `apps/web` | The product: website, dashboard, APIs (Next.js App Router). |
| `apps/web/src/lib` | Server logic, one concern per file: `credits` (tokens), `billing` (Stripe), `interview` + `classify` (the interview), `progress`, `project`, `sandbox*`, `integration` (changes, pull request, merge), `mcp` + `guardrails` (the developer's own coding agent), `*-skill.ts` (the site's and dashboard's own voice commands), `tour`. |
| `apps/web/drizzle` | SQL migrations, applied in order. |
| `docs/` | Setup, deploy, plans, economics (`ECONOMICS.md`). `STATUS.md` records what is real and what is not, step by step. |

## Rules that must not break

- **The skill is the contract.** The AI may only choose among declared acts; answers from the interview and the coding agent may only make an act *stricter* (never add undo, never lower its reach).
- **Nothing changes the developer's code without a yes.** Changes are diffs approved one by one; the pull request goes to an `entoli/…` branch; merging needs an explicit approval.
- **Tokens before cost.** Every action that costs money calls `charge`/`spend` (`lib/credits.ts`) first; prices come from `COSTS` (derived, see `docs/ECONOMICS.md`), never inline numbers.
- **Everything is reachable by voice.** A new dashboard feature needs an act in the right `*-skill.ts` and a handler in its bar; no two acts of one skill may share a phrase (a test enforces it).
- **Calm UI.** One idea per section, details behind `Info` pop-overs or `Dialog`s, long forms in dialogs, buttons are `Submit` (shows it is working).

## Running and checking

```bash
pnpm install
pnpm -r test                                   # every package
pnpm --filter @entoli/web dev                  # local, no keys: in-process Postgres, a local admin user
pnpm --filter @entoli/web ux && pnpm --filter @entoli/web a11y   # browser checks against the dev server
pnpm --filter @entoli/web smoke                # against real accounts, once keys are set
```

Environment variables: `.env.example`. Deploy: `docs/DEPLOY.md`.
