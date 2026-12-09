# Entoli status

Each milestone: what is real, what is stubbed, how to run it.

## M1 — `@entoli/sdk` (packages/sdk) — done

**Real**
- `mount({ el, skill, key, mode })`: validates the skill, draws the command bar and the one-card Stage, sets the instance hooks use.
- `useEntoli(name, slots, handler, { undo, voiceOnly, exact, radius })` (`@entoli/sdk/react`), `useStage()`; `defineAct()` for plain JS (works before or after mount).
- On-device resolution: tacit's tier-0 matcher, ported, not rewritten (`src/engine/`: `local.ts`, `route.ts`, `text.ts`, `mood.ts`, `numbers.ts`, `grammar.ts`, `free.ts`, core `types.ts`). Slot types map to tacit primitives: choice/person → option matching, quantity → number grammar, when → date grammar, freeText → remainder.
- Commit contract (`src/contract.ts`): self + undo → 1.6 s visible hold with "Not that"; settings, other-person, no-undo and model-read acts → explicit yes; external or `exact` → "Do exactly this" with every argument, yes bound to a fingerprint of the card (a stale or foreign fingerprint runs nothing); voiceOnly typed → refused. Skill and code are merged stricter-wins; undo only counts when an undo function exists.
- Receipts with Undo; spoken/typed "yes"/"no" answer the card on stage; missing required slots are asked for.
- Knowledge answers only from `skill.knowledge`; otherwise "I don't know".
- Skill schema + validator (`src/skill.ts`): closed slot types `choice | quantity | when | person | freeText`, radius `self | other-person | external`, layers L1/L2, setting acts require L2. JSON Schema exported for editors.
- Voice: Web Speech API behind a `SpeechProvider` interface (swap in a paid STT/TTS later).
- Builds: ESM + `.d.ts` (`dist/`), plus `dist/entoli.min.js` (IIFE, global `Entoli`). 45 kB min / 17 kB gzip; build fails over 30 kB gzip.

**Stubbed / later**
- Model fallback calls `POST {endpoint}/api/intent` with the app key; the endpoint is built in M5. Without a key everything is on device.
- Voice-turn metering is done server-side in M5; the SDK does not beacon on its own yet.
- Not ported from tacit: Jev tier, outbox/deferred effects, attention gate, menus, eui custom element. The Stage is a smaller DOM renderer following eui's rules (one card, their words above, a way out on every card).

**Run**
```bash
pnpm install
pnpm --filter @entoli/sdk test
pnpm --filter @entoli/sdk build
```

## M2 — `examples/notes-app` (Fieldnotes demo) — done

**Real**
- Vite + React app: Notes (new, search, tag, delete) and Settings (theme, font size, email), persisted in localStorage, with ordinary buttons too.
- Every act in `examples/notes-app/entoli.skill.json` is wired with `useEntoli` to the app's real functions, with undo where the app can take it back.
- Contract in action: new note / search / tag / delete / navigate hold 1.6 s with "Not that"; theme and font size are settings and wait for a yes; font size is range-checked before the card; email is external + exact + voice only: typed is refused, spoken shows exactly the normalised address ("ana at example dot com" → `ana@example.com`) and the yes is bound to that card.
- Knowledge questions answered from the skill only ("can it export to PDF?" → no).
- 8 end-to-end tests (real App + real SDK in jsdom); checked in Chromium (desktop + 390 px), no console errors.
- SDK addition: `prepare` option on acts, so a card always shows what will run.

**Stubbed / later**
- Model fallback is off unless `VITE_ENTOLI_KEY` (and optionally `VITE_ENTOLI_ENDPOINT`) is set; needs M5.
- Voice uses the browser's Web Speech API (Chrome/Edge/Safari); Firefox gets text only.

**Run / deploy**
```bash
pnpm --filter @entoli/example-notes dev
pnpm --filter @entoli/example-notes test
```
Vercel: new project, Root Directory `examples/notes-app`, framework Vite (its `vercel.json` sets the rest). The SDK is compiled from source via a Vite alias, so no separate build step.

## M3 — `apps/web` (Next.js 16, App Router) — done

**Real**
- `/` is the original marketing page, served byte-for-byte from `site/index.html` except the "Ask Entoli" bar, which now runs on `@entoli/sdk` with its own skill (`apps/web/site/site.skill.json`): navigation acts hold 1.6 s, "connect github" is external and shows "Do exactly this", questions answer from the site's knowledge. `scripts/build-site.mjs` does the transform at build time; `site/` stays the source of truth.
- `/login`: GitHub OAuth via Auth.js (read-only identity scopes). JWT sessions; users upserted by GitHub id.
- `/dashboard`: list and create apps (name + repo). Per app: Map (tree + acts table with contract), Knowledge (add/remove), Skill (JSON editor, validated on save, draft/publish, download; publishing L2 requires the L2 plan), Keys (create shown once via the action response, only sha256 stored, revoke), Usage (this month vs plan, estimate, model cost).
- Every data function is owner-scoped; another user's app id 404s.
- Repo connection: GitHub App install link + `/api/github/setup` callback; installation kept only if it can see the repo. App JWT (RS256) and read-only installation tokens are implemented and tested.
- Postgres via Drizzle: Neon HTTP driver in production; PGlite (in-process) for local dev and tests, same migrations (`drizzle/`).
- 8 tests (data layer on real Postgres-in-WASM, GitHub JWT). Browser walkthrough: site bar → exact card → login → create app → paste skill → map → key shown once → invalid skill refused.

**Stubbed / later**
- Tabs Analyze, Billing, Guided integration, Test are placeholders until M4/M6/M7/M8.
- Without `AUTH_GITHUB_ID/SECRET`, dev mode signs you in as a local "dev" user (never in production).

**Run**
```bash
pnpm --filter @entoli/web dev     # http://localhost:3000, no env needed
pnpm --filter @entoli/web test
```
Deploy: Vercel project with Root Directory `apps/web` (Next.js). Set `DATABASE_URL`, `AUTH_*`, `GITHUB_APP_*`, then `pnpm --filter @entoli/web db:migrate` once against the database.

## M4 — Analyzer (`packages/analyzer` + `/api/analyze`) — done

**Real**
- `entoli analyze <path> [--out] [--print] [--no-ai] [--model] [--max-input-tokens]` (`packages/analyzer/bin/entoli.mjs`).
- Static pass with TypeScript's parser (no execution of the repo's code): routes from React Router (`<Route>` and route objects), Next.js app and pages routers (per package in monorepos, route groups dropped, `[id]` → `:id`), Vue Router objects and Nuxt pages; buttons with their handlers (including `x.bind(...)` server actions and `navigate('/x')`), links, forms with typed fields, selects with options, toggles, settings (by place and by word); an import graph assigns each control to the screen that uses it.
- Draft skill: one act per real handler; loose text inputs become slots of the create/submit button next to them; setters named after their field (`theme`, `fontSize`); `nav.open` over the screens; contract guesses (external/other-person/no-undo by words in the code), settings → `kind: setting`, voice only, layer L2. Always validated.
- Claude pass (when `ANTHROPIC_API_KEY` is set): `claude-opus-5-5` (override with `ENTOLI_MODEL`), structured JSON output, server-side refusal fallback, summary capped by `ANALYSIS_MAX_INPUT_TOKENS` (default 60k, the cap is logged), output capped by `ANALYSIS_MAX_OUTPUT_TOKENS` (32k). It cannot add capability: acts must cite control ids from the scan or are dropped; radius/undo/exact/voice-only merge stricter-wins; choice options must exist in the code; the result must validate or the static draft is kept. Tokens and cost are logged per analysis.
- Dashboard: Analyze tab (job runs after the response, page polls), `POST/GET /api/analyze`. Downloads one tarball (codeload for public repos, installation token for private), 80 MB cap, extracts only source files (no symlinks, no node_modules). Result saved as a draft; publishing stays a human step.
- Tests: 15 analyzer (fixtures for React Router, Next app router, Vue, a monorepo, the real Fieldnotes app; merge rules; refusal/truncation; CLI) + 5 web (tarball extraction safety, job success/failure). Live check: this repository analyzed through the dashboard from GitHub (51 files, 9 Next routes, 19 acts).

**Stubbed / not verified here**
- The Claude pass is tested against a stubbed client only: no Anthropic key in this environment, and a live call costs money. First real run will show prompt quality.
- Analysis runs inside the request's `after()` window (max 300 s on Vercel). Very large repos may need a queue later.
- Monorepos are analyzed whole; a per-app subdirectory setting is a later addition.

**Run**
```bash
pnpm --filter @entoli/analyzer build
node packages/analyzer/bin/entoli.mjs analyze examples/notes-app --no-ai --print
ANTHROPIC_API_KEY=... node packages/analyzer/bin/entoli.mjs analyze ./my-app
```

## M5 — Runtime API (`/api/intent`) — done

**Real**
- `POST /api/intent` with `Authorization: Bearer ek_live_…` (CORS enabled; the key is a public client key). Body: what the SDK already sends (`phrase`, `channel`, the wired `acts` with their slot types and runtime options).
- The model only chooses: candidates are acts in the app's **published** skill **and** wired in the calling client; the act name and slot names are `enum`s in the structured-output schema and checked again on return; option slots must match an option; anything else becomes `{ act: null }`. Claude `claude-opus-5-5`, effort low, refusal fallback on. The SDK then applies the commit contract (a model's choice always waits for a yes).
- Metering per app per calendar month (UTC): one text intent per text call, one voice turn per voice call, plus model calls, tokens and cost. Device-resolved voice turns are reported by the SDK (`local`) and metered without a model call.
- Limits before any model call: Developer plan stops at 1,000 text intents (402, on-device matching keeps working); voice needs L1/L2 (402); paid plans get an `x-entoli-warning` header past 80% and overage is billed (M6). Per-key rate limit (default 120/min, `INTENT_RATE_PER_MIN`, Postgres-backed so it holds across instances). Optional allowed origins per app (Keys tab), including `*.vercel.app` wildcards.
- No model configured: answers `{ act: null, reason: 'model unavailable' }` and does not meter.
- SDK: shows the server's error text; reports voice turns resolved on the device.
- Tests: 10 for the handler (keys, origins, publish gate, choose-only, invented acts, runtime options, metering, plan limits, rate limit).

**Limits of v0.1**
- With the browser's Web Speech API, voice metering of device-resolved turns relies on the SDK reporting them; it becomes enforceable once speech runs through a server-side provider.

## M6 — Billing (Stripe) — done (needs your Stripe account to go live)

**Real**
- Billing tab per app: plan cards (Developer $0 / L1 $49 / L2 $299), Stripe Checkout for upgrades, customer portal (invoices, card, cancellation), managed setup request ($2,500 one-time Checkout that opens a request listed in the dashboard).
- One Stripe customer per app (meters aggregate per customer, so two apps never bill against each other).
- Plans change only from verified webhooks (`/api/stripe/webhook`: `checkout.session.completed`, `customer.subscription.created|updated|deleted`); a lapsed or cancelled subscription drops the app to Developer.
- Metered billing with Stripe Billing Meters: hourly cron (`/api/cron/usage`, `vercel.json`) reports voice turns and text overage as deltas since the last report, with idempotent event identifiers; reported counters stored per app per month.
- `scripts/stripe-setup.mjs` creates (idempotently) the two meters, five products and six prices with lookup keys: no price ids in env vars.
- Limits enforced in `/api/intent`: Developer plan hard stop at 1,000 text intents and only one free app per account; voice only on L1/L2; paid plans warned past 80%, overage billed at $2 / 1,000.
- Dev mode without Stripe: a plan switcher on the Billing tab to try the limits.
- Tests: 7 (Checkout parameters, signed webhooks verified with Stripe's own test signatures, plan transitions, managed request paid, usage deltas and idempotency, one free app). Live: the Fieldnotes build calls the local `/api/intent` cross-origin with a real key (OPTIONS 204, POST 200).

**Notes**
- Included intents count by calendar month (UTC); Stripe invoices on the subscription's anniversary. Overage is reported as it happens, so it lands on whichever invoice is open.
- Nothing has been charged or created in a real Stripe account from here.

## M7 — Guided integration (paid) — done (PR step needs the GitHub App)

**Real**
- Guided integration tab, L1/L2 plans only. Interview: features to expose (from the skill), layer, text or voice, design (Entoli's / inherit the app's / generated from the app's CSS variables), who may change settings (anyone / admins / nobody), confirmation (contract / always ask).
- Changes prepared per file and shown as unified diffs: `entoli.skill.json` (only the chosen features; settings dropped on L1 or "nobody"), `@entoli/sdk` dependency, a bootstrap (`src/entoli.ts` for Vite/React, `components/EntoliBar.tsx` for Next.js), the entry import, an optional theme file — all deterministic. Wiring `useEntoli` into existing components is done by Claude, one call per file, using the act locations recorded by the analysis; the result must parse and must actually wire something, or it is not offered.
- Each change is approved, rejected or reset on its own. "Open pull request" commits only approved changes as one commit on `entoli/integration-…` and opens one PR, with a write-scoped installation token requested at that moment. A file that changed on the default branch since it was read is refused, not overwritten.
- SDK: `mount({ confirm: 'always' })` makes every act wait for a yes.
- Tests: 11 (interview parsing, settings policy, paid gate, theme, dependency edit, generation against the real Fieldnotes source, broken model edits refused, no-model path, PR contents, drift refusal, missing write permission). Browser: interview → changes → approve → PR correctly refused without an installation.

**Needs / limits**
- Wiring edits need `ANTHROPIC_API_KEY`; without it only the setup changes are prepared (the notes say so). Not run against a live model here.
- The PR needs the GitHub App with contents + pull requests **write** permissions (the developer approves them when asked).
- The generated code depends on `@entoli/sdk` from npm: publish the package first.
- Monorepos: the entry is chosen from the package that owns the first analyzed file.

## M8 — Tester (`packages/tester`) — done

**Real**
- `walkMap(skill, url, browser)`: opens every screen with a concrete path (must answer < 400 with no uncaught page error), finds every mapped node by its selector on its screen (shared nodes on the first screen). Coverage = verified ÷ checkable; screens with route parameters and nodes without selectors are listed as "not checkable", not counted.
- CLI `entoli-test <skill.json> <url> [--json] [--min 90] [--upload <dashboard> --key <ek_live_…>]`, exit code 2 on broken nodes or low coverage (CI gate).
- Dashboard Test tab: preview URL (production: public https only, no private/loopback/link-local addresses), "Run the walk now" (local Chromium in dev, `BROWSER_WS_ENDPOINT` for a hosted browser in production), runs list with coverage, broken paths and reasons. `POST /api/test-runs` takes CI uploads with the app key (validated, rate-limited).
- Tests: real Chromium against a static site with known present/missing/erroring/404 pages, and the Fieldnotes build against its own skill (100%, nothing broken); URL guard; report validation. Live: dashboard run on Fieldnotes → 100%, 10/10.

**Needs**
- On Vercel there is no local browser: set `BROWSER_WS_ENDPOINT` (e.g. a hosted Chromium service) or use the CI upload.
- Pages behind a login are walked as an anonymous visitor.

## M9 — Launch polish — done

**Real**
- Public pages: `/docs` (quickstart in 3 steps), `/docs/skill` (format), `/docs/safety` (safety model), `/pricing`; `/terms` and `/privacy` as clearly marked drafts for counsel.
- 404 and error pages; empty states across the dashboard.
- Rate limits: intent API per key, analyses (10/h per user), integrations (6/h), CI report uploads (30/h per app).
- Analytics: Vercel Web Analytics (cookie-less) on the dashboard and the marketing page.
- Build fix: the web build now runs its site/SDK/analyzer/tester step explicitly (pnpm does not run `prebuild` hooks), so Vercel builds what was tested.
- `README.md`: what Entoli is, 3-step integration, repository layout, local run, deploy.
- Production build clean (no warnings); 107 tests across 5 packages.

## Product model update — layers per feature, two plans, the voice tool — done

**What changed (from the owner's brief)**
- **Layer 1** = no AI: typed or spoken (transcribed) requests are matched on the device and the menu responds. **Layer 2** = Entoli's AI answers (spoken back in voice mode), then the change goes on the card under the same contract. The layer is chosen **per act**: `"layer": "L1" | "L2" | "off"` in the skill (overrides the app's), set in the Map tab or by voice. The AI is only ever offered L2 acts; L1 acts it never sees; `off` acts are never matched. Settings are no longer tied to a layer (they always need a yes).
- **Plans**: Developer $0 (1 app, L1, text). **L1 $49 = the skill**: analyzer, map, SDK, tester, voice input as transcription, export to coding agents, bring your own AI (`resolver`). No Entoli AI, nothing metered, one flat Stripe price. **L2 $299 = skill + integration**: Entoli AI at runtime (100,000 intents, $0.015 per AI voice turn, $2 per 1,000 over), the voice tool (300 turns a month, `VOICE_TOOL_TURNS`), and the integration pull request.
- **Voice tool**: every app page in the dashboard has an Entoli bar running on the dashboard's own skill (go to a tab, analyze, prepare the integration with answers, approve/reject/approve all, set a feature's layer, publish, open the pull request). L2 apps: Layer 2, AI via `/api/studio/intent`, metered against the quota. Other plans: the same bar as Layer 1 (device only).
- **Skill export for coding agents** (L1 and L2): Skill tab downloads a Claude Code skill (`.claude/skills/entoli/SKILL.md`), a Cursor rule or an AGENTS.md section, carrying the skill, where each act lives in the code, and how to wire it.
- SDK: `layer` option; L2 asks the AI for every new request with the device's match as a hint; if the AI agrees with the device the small reversible act still runs after the hold, otherwise it waits for a yes; replies shown above the card and spoken; yes/no stay on the device; AI unreachable → device fallback. L1 never calls Entoli with an app key; `resolver` = bring your own AI. Voice-turn beacon removed (AI turns are metered on the server).
- Marketing page, pricing page, docs and README updated to the new model.
- Tests: SDK 45, web 55. Live: the dashboard driven by its own bar (navigate with hold and Undo, approve all, exact "Open the pull request" card).

**Not verified here**: the AI replies (no model key in this environment; the L2 path ran on its device fallback, and the AI path is covered by tests with a stand-in model).

## Voice tool, step 1 — always-on voice conversation — done (provider not run live)

Plan for the whole voice tool: `docs/VOICE_TOOL_PLAN.md` (7 steps, decisions recorded, acceptance test per step). Step 1 is built.

**Real**
- SDK: `startLive(entoli, provider)` bridges spoken transcripts into `entoli.hear`, so the commit contract is unchanged: a spoken "yes" confirms the "Do exactly this" card that was just read out, a held action's outcome is spoken when it lands, talking over the reply interrupts it, mute stops listening and speaking, idle (5 min) and session (30 min) caps. `spokenFor` decides what each card sounds like.
- Providers: `openaiRealtime` (WebRTC, short-lived key; the model is created with auto-replies off, so it only says what Entoli tells it) and `browserLive` (continuous browser recognition, no account).
- Server: `POST /api/voice/session` (L2 only, owner only, monthly live minutes `VOICE_LIVE_MINUTES` default 120, mints the short-lived key; the real key never reaches the browser), `POST /api/voice/heartbeat` (meters live seconds, a single claim capped, rate-limited, tells the client to stop at zero). Usage tab shows live minutes.
- Dashboard: an orb in the dock (off / connecting / listening / speaking / muted), one click on, one click off, a real mute, minutes left. Off by default: typing and one-at-a-time instructions stay the normal way.
- Tests: SDK 57, web 62 (+ the earlier suites). Browser: the orb loads, the session route answers, and with no provider key it falls back to browser recognition and says so.

**Not verified**: the OpenAI Realtime calls (client secret, WebRTC `/v1/realtime/calls`, event names) follow the documented API but were never run here (no key). Expect small fixes on the first live run. ElevenLabs is not built; the interface is ready for it.

## Voice tool, step 2 — Entoli MCP server (orchestrator and guardrail) — done

**Real**
- `POST /api/mcp`: a remote MCP server (Streamable HTTP, stateless, JSON), per-app tokens (`em_…`, hashed, shown once, revocable; Keys tab shows copy-paste setup for Claude Code and Cursor). L2 plan only; rate-limited.
- Seven tools for the developer's own agent: `get_skill`, `get_guardrails`, `list_acts_to_wire`, `get_instructions` (exact wiring per act), `report_progress`, `submit_change`, `get_change_status`. The server also sends orchestration guidance in the MCP `instructions` field.
- Guardrails (`lib/guardrails.ts`, pure and tested): (1) only files an integration needs: the exposed acts' source files, the entry, the skill, package.json, bootstrap/theme files, no `..`/absolute/`.env`/workflows; (2) only acts in the skill and never an "off" one; (3) never a weaker contract: radius, exact, voiceOnly, undo, setting kind, and the skill file may only tighten and never add acts or give the AI more reach; options must be literals so they can be checked; (4) package.json may only gain `@entoli/sdk`.
- The agent cannot write to the repository. `submit_change` stores a pending diff (against the live file on GitHub) in the same Guided integration list, approved one by one, then one pull request; a revised submission replaces the earlier one; refusals are logged and shown with reasons.
- Dashboard: agent tokens in Keys; "Your coding agent" activity feed in Guided integration.
- Tests: 17 guardrail tests, and 6 with the **official MCP client** over real HTTP (handshake, tools, full submit/approve loop, 7 refusal cases, revision, auth, JSON-RPC edge cases). Also checked against the running Next server with a real client.

**Not verified**: with Claude Code or Cursor themselves (tested with the official SDK client, which they use). Base-file reads use the GitHub contents API (installation token for private repos): the live path is untested here.

## Voice tool, step 3 — test sandbox windows — done (Vercel path not run live)

**Real**
- `Test sandbox` tab (L2): boots the developer's app in an isolated sandbox with the Entoli layer applied, shows it in live windows (one iframe per screen), and keeps the log, what was applied, and the checks. Start / restart / stop; one live sandbox per app; 30-minute life; rate-limited.
- **Judge before approving**: the integration's changes that are *not rejected* are overlaid, approved and still-pending alike, and marked "waiting for you" in the tab. Rejected changes never run.
- Providers behind one interface: **Vercel Sandbox** (`@vercel/sandbox` v4, production default) and a **local** sandbox (dev and tests only: it refuses to start in production because it would run developers' code on our machine). Stopping kills the whole process tree (found by a test: `npm run dev` had left an orphan server).
- Stack detection: npm / pnpm / yarn, Vite / Next / plain Node; plainly says why when it cannot (no package.json at the root, no dev/start script, too large). No secrets or env from the developer's project are copied in.
- Checks (`packages/tester`): the map walk, plus **phrase checks**: each connected act's phrase is typed into the app's real bar and the card is read: understood / ran and then undone (safe held acts only) / not understood / wrong act / failed / not checked (no bar yet). Anything that needs a yes is never confirmed. Results are shown as a table with reasons, stored, and the walk also lands in the Test tab.
- Voice-tool acts: "start the sandbox", "run the checks"; "go to the sandbox".
- Tests: sandbox end to end with a real fixture app, real `npm install`, real dev server and real Chromium (overlay of approved/pending/rejected, 100% walk, 2 of 3 acts good with the unwired one caught, bar-missing path, failure path, stop really stops, production refusal, path escape); phrase checks on the real Fieldnotes build; stack detection. Dashboard checked against a real GitHub download.

**Not verified here**: the Vercel Sandbox provider (written against the v4 types; no credentials here), and apps that need a database or secrets (they run only as far as they can; the log says where they stop). Monorepo sub-apps (no root package.json) are not started yet: a later addition.

## Voice tool, step 4 — design-system extractor — done

**Real**
- New package `@entoli/design`: colour maths (hex/rgb/hsl/shadcn triples, WCAG contrast), **static** extraction, **runtime** sampling, merge, tweak, theme generation.
- Static: CSS/SCSS custom properties in `:root` and in dark selectors (`.dark`, `[data-theme=dark]`, `prefers-color-scheme`), body declarations, radii on cards/buttons, `@font-face`; Tailwind config (colours incl. `hsl(var(--x))`, fontFamily, borderRadius); theme objects (MUI `createTheme` palette/typography/shape, Chakra `extendTheme`, any `colors`/`fonts`/`radii`); styled-components/emotion global styles; Google Fonts links. Each value records where it came from.
- Runtime: computed styles from the real running page (page and text colours, the first vivid filled button as the accent, secondary text, input/card borders, heading/code fonts, median radius, card shadow). The running app wins over the code for what people see; the code is the only source for dark mode.
- Colours the app does not define are derived from the ones it does (a dark app gets a dark card and readable muted text); translucent colours are blended over the background of their own mode (a bug found by looking at this repo's own dark mode).
- The SDK now exposes theme variables (`--e-font`, `--e-font-display`, `--e-font-mono`, `--e-radius`, `--e-on-accent`, `--e-shadow-exact` plus the colour ones) with zero-specificity defaults, so a theme wins whatever order stylesheets load in (a bug the browser test caught).
- Proof in a real browser: sampled from a styled page, the **real Entoli bar and card** take the app's background, radius, ink, heading font, accent, readable button text and hard shadow.
- Dashboard **Design** tab (L2): extract from the repo, look at the running app/sandbox, live light and dark previews drawn by the real stylesheet, a table of every token and where it came from, adjust in plain words ("rounder", "no shadow", "make the accent blue", "use #2563eb as the accent"), undo all. Tweaks are replayed on top, so re-extracting keeps them. Voice acts: "match my design", "make it rounder".
- Used downstream: the integration's `entoli.theme.css` follows the extracted design (unless the developer picked Entoli's own look), and the MCP server gives the developer's agent `get_design_tokens` (tokens plus ready theme CSS).
- Tests: 13 in the package (3 kinds of app, colour, merge/derive/tweak/theme, real-Chromium sampling and themed bar) and 5 in the web app.

**Not done on purpose**: no screenshot-diff image comparison (computed-style assertions on the real page are stricter and not flaky); font files are not downloaded (the stack is kept, and Google Fonts are loaded by the app itself).

## Voice tool, step 5 — the proposal conversation — done

**Real**
- "What should Entoli take over?": every act gets a recommendation with a reason in plain words. **L2** (the AI answers): several details, free text, a time or a person, and undoable: one sentence replaces several clicks. **L1** (the device answers): short, predictable acts, no AI, no cost. **Manual (off)**: reaches outside the app, or cannot be undone and looks destructive (pay, delete, publish, passwords); an act that affects another person is helped by the AI but always asks. Deterministic (same skill, same proposal), so the reasons are checkable and nothing can invent an act.
- Spoken as a conversation: "I found 8 features. I would hand New note, Search notes and Change font size to the AI… I would keep Tag note, Delete note, Go to and 1 more on the device… And I would leave Change email manual… Say accept to apply it, or ask why." Then **"why is change email manual?"** explains, **"accept the proposal"** asks for a yes (it changes what the AI can reach) and applies per-act layers to the skill, and it is **undoable** (the previous layers are restored exactly).
- Map tab: a "What should Entoli take over?" card (grouped, reasons, Accept / Undo); the layer table below stays editable.
- **Announcements**: while the live conversation is on, the dashboard polls what the developer's own coding agent did (`/api/studio/events`) and says it: "Your agent wired search. Your agent submitted a change to src/App.tsx: Wire new note. It is waiting for your approval." / blocked / "The guardrails stopped your agent…". Quiet about "started".
- SDK additions: `say` on an act (what is said when it finishes, instead of "Done: …"), `LiveSession.say()` for unprompted speech, and `readOnly` acts (run at once: nothing to veto or undo; never loosens settings, external, exact, voice-only or AI-picked acts). The dashboard's own acts now suggest the next step when they finish ("When it is done, ask me what to expose.").
- Found by the acceptance test: the proposal answered "Say yes to go ahead" because the contract only let undoable acts run without a yes (→ `readOnly`); stale layer dropdowns after accepting (→ keyed forms); an awkward spoken list.
- Tests: 13 on the engine/announcements/skill hygiene (including "no two dashboard acts share a trigger phrase"), 2 on the full spoken flow (real runtime, real dashboard skill, real live session with a fake voice, real database: propose → why → accept needs yes → yes → layers set; and "no" changes nothing), 3 on `readOnly`, 2 on `say`, 1 on announcements. Real dashboard checked: propose, accept, undo.

**Not done**: no Claude pass over the proposal (the analyzer's model review already judges radius and undo; a second opinion here would make the reasons uncheckable). The spoken conversation has only been run with a fake voice provider and the typed bar; with a real realtime key it is unverified (as step 1).

## Voice tool, step 6 — blank start and copy-and-rebuild — done

**Real**
- **From empty**: describe the app → Entoli writes the skill first (screens, acts, knowledge; the model drafts it, validated, one retry, else an honest empty skill) → a dependency-free starter (server, page, SDK bundle, skill) whose bar is mounted and whose acts are placeholders → the developer's own agent builds the rest over MCP. Without a model key it starts with one empty screen and says so (no invented skill).
- **Copy and rebuild**: the original repo stays untouched in `apps.repo`; a copy of its text source (no `.env`, no `node_modules`, size-capped) becomes the project. Two sandboxes per app by role (`new`, `original`) run side by side; the same map walk and phrase checks run on both and `compare` says which reaches more.
- Files live in the database (`project_files`, migration 0010), not in any repository, until exported as a **zip**. Approving an agent's change writes the file into the project (no PR: there is no repository).
- **Guardrails in project mode**: any normal source path, never `.env*`, `.git`, `node_modules`; `package.json` may not have install/prepare scripts; the contract rules on act code and the tighten-only skill rule are unchanged.
- Dashboard: "Build a new app on Entoli" form, a **Project** tab (files, run new/original, side-by-side results, zip). 5 new projects a day per user.
- Tests (7, real sandbox + real Chromium): the starter passes the map walk and every phrase; rebuild copies only source and both sides run with the same checks; MCP refuses `.env` and `postinstall`, approving writes the file; invalid draft retried then empty; zip matches.

**Not done / not verified**
- The model-drafted skill was only tested with a fake drafter (no key here). Rebuild was tested on a small fixture, not a real GitHub repo; apps needing a database or secrets run only as far as they can without them. Un-approving a change after approval does not remove the file (submit a revision instead). No voice act for "start a project" yet: it starts from the dashboard form.

## Voice tool, step 7 — launch pass — done (the voice-tool plan is complete)

**Real**
- **Cost controls**: one live session is capped at 10 minutes and turns itself off after 3 quiet minutes (server-set, enforced by the SDK's `maxMs`/`idleMs`); a heartbeat can claim at most 70 s; the month's minutes stop the session; sessions are limited per app (20/h) and now per person (40/h across apps).
- **Visible listening + mute**: the orb says "Listening · microphone on" / "Muted · microphone off", mute is one click, off by default.
- **Privacy**: new Voice section (audio goes browser → provider with a 2-minute key; we do not record or store audio; only seconds are metered; projects stored until the app is deleted; zip export); OpenAI added as a sub-processor. Still a **draft for counsel**.
- **Pricing**: the L2 card lists the real live-minutes number and the new "start from empty or rebuild" line (both come from `PLANS`, so they cannot drift).
- **Docs**: `/docs/voice` "Integrate by voice" (start, talk it through, the agent, sandbox, limits, privacy), linked from the docs nav.
- **Recorded run**: `docs/DEMO_RUN.md`, produced by `apps/web/test/demo.test.ts` against the real database, real MCP handler, real sandbox and real Chromium: describe → skill → proposal → why → accept (needs yes) → agent builds, one change refused by the guardrails → announced → approve → sandbox passes (2 of 2 screens, 2 of 2 phrases) → zip.
- Small fix found on the way: the spoken proposal said "they are" for a single feature.
- Tests: web 123 (3 new), whole repo green, typecheck clean, production build clean.

**Not verified (needs your keys/accounts)**: a real OpenAI Realtime conversation, Claude drafting the skill and the proposals' model-side parts, a real coding agent over MCP, the Vercel Sandbox provider, real Stripe, the GitHub App pull-request step, a hosted browser for the checks. The demo run uses fakes for exactly these; it proves the flow and the guardrails, not model quality or audio.

## Hardening week — done

**Real, tested**
- **Gaps closed**: un-approving a change now restores the project file (or deletes one the change created); "start a new project" is a voice act (asks for a yes: it cannot be undone); drafting and copying are limited per day (2 / 3 on the free plan, 10 / 20 once you pay); `.ENV` is blocked as well as `.env`.
- **Monorepos**: connect `owner/name#apps/web` (or a github `tree` URL). The sandbox, the original and the rebuild start in that folder (never outside the checkout). Run against this very repository: the folder is found; the sandbox now says plainly that an app with `workspace:*` dependencies cannot run alone, instead of failing inside `npm install`.
- **Starter templates**: plain HTML, **Vite + React**, **Next.js** (all load the SDK bundle from `public/`, so no npm publish is needed). Both framework templates were run for real: npm install, dev server, 100% of the map reached, every phrase understood. No Expo template: the bundle is DOM-based.
- **Evals** (`pnpm --filter @entoli/web eval`; the deterministic ones also run in `pnpm test`): device matcher (37 labelled phrases), analyzer (notes app), proposal (vs. a careful human), and a **live Claude resolver eval** (skipped without `ANTHROPIC_API_KEY`). **They found real bugs, now fixed**: "find meeting notes" and "show notes about travel" ran *Open* instead of *Search* (a slot value alone outranked a phrase the person said), "export my notes to pdf" ran *Open* instead of saying the app can't, and the analyzer invented an "Example" feature from demo chips. Matcher now: 28/29, **0 wrong acts**, 0 acts for non-requests. Floors are enforced.
- **Accessibility and mobile**: axe-core (WCAG 2.1 A/AA + best practice) at 375 px and 1280 px over 21 pages: fixed heading order, colour contrast, keyboard access to code blocks, empty table headers, landmarks (the Stage is now a labelled region). `pnpm --filter @entoli/web a11y` repeats it (it caught one of my own regressions). No sideways scrolling at phone width.
- **First run**: a "Getting started" checklist computed from what exists (7 steps, next one highlighted); sandbox and project failures explained in plain words with the fix, technical detail folded away.
- **Smoke test** against your real accounts: `pnpm --filter @entoli/web smoke` (database + migrations, both GitHub credentials, Claude, Stripe prices/meters/webhook, OpenAI key mint, Vercel Sandbox boot, hosted browser, cron route). `/api/health` added.
- **Landing**: a "Say the app into existence" section with the recorded run.

**Not done, and why**
- **ElevenLabs provider**: not built. It needs their realtime speech-to-text and streaming text-to-speech protocols; I cannot reach their docs from here and will not write a provider from memory. The `LiveProvider` interface is ready.
- **Contract replays for OpenAI, GitHub, Vercel Sandbox**: not possible without reaching their APIs; the smoke test is the replacement (it checks the real shapes on day one). Stripe webhooks were already tested with the real library's signing.
- The device matcher still misses vague paraphrases without a number ("make the text bigger"): Layer 2 handles those; the live resolver eval measures it once you have a key.

## Recognising a real app — done (tested on 47 third-party apps)

**The question**: point Entoli at an existing project: does it recognise what it is, and does it say how to implement Entoli in it?

**Real, tested**
- `entoli inspect <path>` (and, in the dashboard, the Analyze tab after a run): what kind of app it is **from evidence in its files** (never from its name), language, bundler, package manager, start command, where the bar mounts, how many features were found and where (`file:line`), concrete integration steps in that framework's idiom, and honest caveats. It also says how much Entoli can do for it: **full** (React, Next.js, Remix: read the code, wire with hooks), **partial** (Vue, Svelte, Nuxt, jQuery, Backbone, AngularJS, Knockout, plain HTML… read from markup, wire with `defineAct`), **host only** (Angular, Dojo, Ext JS… can host the bar, name features by hand), **none** (React Native/Expo, a server with no UI: said plainly).
- The scanner now reads **HTML, Svelte markup, and HTML written inside JavaScript strings** (Lit, vanilla), with handlers from `onclick`, `@click`, `ng-click`, `data-bind="click:"`, `on:click`, names unlabelled icon buttons from their id/class, and ignores Handlebars tags and quoted `>`.
- **Corpus test, third-party code from npm** (`create-vite`: 16 official templates; `todomvc`: ~60 independent implementations by their framework authors; folder name = ground truth): **46 of 47 recognised correctly** (the miss: Google Closure → "plain JS"), **39 of 47 get at least one feature found**. Reproduce: see `apps/web/evals/corpus.eval.test.ts`.
- **Live, real GitHub**: through the real dashboard, `Djoek47/entoli#examples/notes-app` was downloaded from GitHub, recognised as **React (Vite), TypeScript, mount in src/main.tsx**, 7 features with exact `file:line`, and the caveat that it depends on monorepo-local packages so the sandbox cannot install it alone.
- Dev fix found on the way: the local dev database lived inside the watched folder and made `next dev` reload forever; it now lives in `~/.entoli/dev`.

**Not possible from here, said plainly**: this environment's network reaches only this repository on GitHub (other repos return 403), so "a random GitHub project" was tested with real third-party apps from npm and with this repo's own example, not with arbitrary GitHub repos. Run `entoli inspect` on any repo you clone to check it yourself.

**Known limits**: Qwik-style inline handlers (`onClick$={() => count.value++}`) have no function name to find; compiled-from-another-language apps (GWT, Dart) are recognised but their UI is only found if it is in plain markup; unknown libraries are reported as "plain HTML and JavaScript (no framework Entoli knows)".

## Dashboard UI and client behaviour — done

**Real, checked in a real browser** (`pnpm --filter @entoli/web ux`, 16 checks; `pnpm --filter @entoli/web a11y` still clean on 21 pages × 2 widths)
- **Add an app**: one card with three ways in (connect a repository / start from empty / copy and rebuild). Only the fields for the chosen way show; the repository is checked as you type with the server's own rules (`lib/repo-spec.ts`, now shared), the name is suggested from the repo or folder, and "Copy and start" stays disabled until there is an original. Templates are choice cards, not a dropdown.
- **Working states everywhere**: every server-action button (41 of them) shows it is working and cannot be double-clicked (`components/Submit`, `useFormStatus`); slow ones say what is happening ("Writing the skill and the starter… (up to a minute)", "Walking the map and trying every phrase…").
- **Layer choices save themselves** (`components/AutoSelect`): pick L2/L1/off and it is saved, with a "Saving…" status; without JavaScript the Set button comes back.
- **Getting started** collapses to a one-line progress strip with the next step once you are under way; open/closed is remembered per app (this browser only).
- **Tabs** in the order people use them; "Project" only for apps started on Entoli; the current tab scrolls into view on a phone. The voice bar knows "go to project".
- **Phone**: the acts table becomes labelled cards; no sideways scrolling.
- **Fixed on the way**: the Repository box on the Map tab dropped `#folder`, so saving it again would have silently moved a monorepo app back to the repository root. App cards and headers now say what each app is (repo#folder, started from empty, rebuilding X).

## Launch step 1 — database: Supabase or Neon — done
- Any Postgres `DATABASE_URL` works: Neon URLs use Neon's HTTP driver, everything else (Supabase pooler, plain Postgres) uses `postgres` with prepared statements off (needed by Supabase's :6543 pooler). `db:migrate` does the same. Verified against a real Postgres 16: all migrations apply, the app's reads and writes work (`test/live/postgres.test.ts`, opt-in with `ENTOLI_PG_URL`).

## Launch step 2 — sign in, pay, tokens — done
- **One subscription per account** (Stripe Checkout): access to everything and **20,000 tokens every paid month** (granted on `invoice.paid`, once per invoice). **Packs** of 10,000 tokens (granted once the payment is paid). Unused tokens stay. Cancelling closes the paid features; the tokens stay. Prices: `ENTOLI_PRICE_CENTS` (default $49), `ENTOLI_PACK_CENTS` (default $25); token amounts: `ENTOLI_TOKENS_PER_PERIOD`, `ENTOLI_TOKENS_PER_PACK`. `scripts/stripe-setup.mjs` creates both prices; add `invoice.paid` to the webhook events.
- **Tokens ledger** (`credit_ledger`, migration 0013): every grant and spend is a row; the balance is the sum. Costs in one place (`lib/credits.ts`): read the code 10 (50 with the model review), interview turn 5, live voice minute 10, sandbox 25, prepared file 20, drafted skill 20, proposal 5. Charged at each of those actions; an empty account gets a plain "This needs 25 tokens and you have 0. Top up in Billing." Without Stripe configured, spends are recorded but never refused.
- **Paywall**: after sign-in, the dashboard, every app page and every server action need an active subscription (or admin); otherwise the person lands on **Billing** (subscribe, balance, what costs what, history, invoices/cancel via the Stripe portal). The token balance is in the header.
- **Admin** (`ADMIN_LOGINS=login1,login2`): never blocked, unlimited tokens, and `/dashboard/admin` lists accounts and can give tokens or give/remove access without Stripe (for testers). In local development the dev user is the admin.
- Tests: 6 new (ledger, idempotent grants, enforcement on/off, admin, refusal message on a real action, the whole Stripe path with real signing: subscribe → apps open → monthly grants once per invoice → cancel keeps tokens; packs once paid, once).

## Launch step 3 — the Studio: read, interview by voice, style, integrate, try on a phone, feedback — done

**Real, driven end to end in a real browser** (create an app from the real GitHub repo → read and map → interview → phone preview → feedback)
- **Integration level chosen at the start** (Add an app): **Layer 1, the menus answer** (the device matches what people say to a feature; no AI at runtime, no running cost) or **Layer 2, Entoli's AI answers** (whole sentences, answers about the app, fills in details; deeper interview and integration, about twice the tokens). It is written into the skill.
- **App categories** (`lib/classify.ts`): store, restaurant/menu, booking, social, messaging, productivity, media, game, dashboard, finance, health, education, travel, CRM, developer tool, marketplace, general: classified from the features, screens, routes and dependencies the scan found, and re-classified from what the owner says. Each category brings its own questions (a store is asked whether people may buy by voice; a game whether "pause" must always work; a dashboard which filters matter).
- **The interview** (`lib/interview.ts`, pattern from Circe et Venus' mimic interview: answers → a structured profile patch): what the app is for, the category's questions, then each feature found in the code by name and file ("I found "Add note" in src/App.tsx: what does it do, can it be undone?"), what the app cannot do, the tone. Natural phrasing, no question asked twice in other words, "skip" works and is acknowledged kindly. With `ANTHROPIC_API_KEY`, Claude reads long answers that cover several topics and phrases the next question from what was just said. **Context bar** 0-99%.
- Answers are **written into the skill**, only ever stricter: "it cannot be undone" removes undo, "it notifies the team" makes it affect other people, descriptions, an "about this app" answer, and honest "No, Fieldnotes can't print" answers.
- **Voice first**: turn the microphone on once; Entoli asks out loud, the answer is heard, the next question is asked. Typing works too. Each turn costs 5 tokens (10 on Layer 2).
- **Studio** tab (first tab; new apps open on it): an **integration progress bar** across read → interview → style → integrate → try → feedback. It stops at 99% until the owner says the menus work: on the main features for Layer 1, on every exposed feature for Layer 2.
- **Phone preview**: the real Entoli bar with the app's skill inside a phone frame, clearly labelled as a simulation (each feature says what it would do); with a sandbox running, the real app can be shown in the frame instead. "Works" / "Needs a fix" per feature.
- SDK: `mount({ global: false })` so a local bar (the preview) never takes over the page's own instance.
- Fixed on the way: the dashboard header overflowed on a phone; "Read my code" from the Studio jumped to another tab.
- Tests: 9 interview/classification tests, 1 SDK test; accessibility audit clean on 24 pages × 2 widths; UX checks updated.

**Not yet**: the Ship step still uses the existing pull-request page (approve-and-merge from Entoli comes next); voice across the whole site for paid accounts comes next; the interview's model path is not run live (no key here).

## Launch step 4 — voice everywhere, for members — done
- Voice belongs to the **account**: members (and admins) can run the dashboard by voice on every page, with no typing; others can type to the bar. Each command the AI understands costs 2 tokens; live voice costs 10 tokens per started minute, inside an app or outside one (dashboard home: metered on the account). The old monthly turn quota is gone: tokens replace it.
- **Dashboard home bar**: "connect acme slash shop with layer two", "build a new app: a booking app for barbers", "open Corner Shop", "show my tokens", "buy tokens" (spending money always asks first). It answers "what is the difference between text mode and voice mode?", "which layer?", "how do tokens work?" from its own knowledge. Runs on the device (free).
- **Studio by voice**: "interview me" hands the microphone to the interview (the page's live voice yields it), "try it on a phone", "this one works" / "needs a fix" for any feature, plus every earlier command (read my code, take my style, approve, open the pull request…).
- SDK: "what / which / why" questions are now answered from the app's knowledge when it covers them (before, only "can / does / is / how" questions were); others still go to the features.
- Tests: home bar on the device (5), account voice metering, voice tool tokens; all green.

## Launch step 5 — a calmer interface — done
- **Less on every page**: explanations moved behind small ⓘ pop-overs (`components/Info`), forms into dialogs (`components/Dialog`), secondary pages into a "More" menu (`components/Menu`).
- **Dashboard**: "Your apps" and a **+ New app** button that opens the form in a dialog (open by default for a first app). App cards: name, one line, the layer. The form: three short choices ("My app exists", "I have an idea", "Rebuild an app"), depth as two small cards (Layer 1 · Menus / Layer 2 · AI) with details behind ⓘ.
- **App pages**: three tabs (Studio, Map, Integrate) + More (Analysis, Knowledge, Skill file, Style, Sandbox, Tests, Keys, Usage).
- **Studio, one step at a time**: a single progress line, then six steps as rows; only the current step is open (the first unfinished one, or the one clicked) and it moves on by itself when a step is done. One short line per step.
- **Map**: the repository on one line ("Change" opens a dialog); features as a simple list with a layer picker each, details (phrases, what it asks for, undo, who it affects) behind ⓘ; layer suggestions as two small buttons; screens and controls folded away.
- **The bar is no longer in the way**: an "Ask Entoli" button in the corner opens it (or press /); Escape closes it. It opens by itself when a card needs an answer or live voice starts, and the corner button turns into "Listening" whenever the microphone is on, even with the bar closed.
- Checked: UX script (15 checks) and the Studio drive pass on the new layout; accessibility audit clean on 24 pages × 2 widths (it caught the docs nav scrolling sideways on a phone and an unnamed meter: fixed).

## Launch step 6 — the website, finished — done
- **One calm page** at `/` (a Next.js page now, so it knows who is signed in): the hero with **ἐντολή · a command** and one sentence ("Your app, by voice."), then How it works (Connect · Interview · Try · Ship), **Text or voice** (what each mode is, who it is for, same safety), **Two depths** (Layer 1 · Menus / Layer 2 · AI), the Studio (with a phone showing a spoken request and its confirmation), Integrate (your agent, or Entoli, you approve, its own branch), Pricing (one subscription, tokens, packs, what tokens pay for), and Brand (the mark, ἐντολή, the three colours). One idea per section, one line each.
- **The website is operable by voice**: "show me pricing", "take me to the layers", "get started", and questions ("what is the difference between text mode and voice mode?", "does it work for an iOS app?": honestly no). Members get always-on voice (metered in tokens); everyone else can type to it. Same "Ask Entoli" corner button as the dashboard.
- The previous long page is kept at `/classic`.
- Checked in a real browser (voice command scrolled to Pricing, knowledge answered, no sideways scrolling on a phone); accessibility audit clean; production build clean.

## Launch step 7 — Ship: approve and merge from Entoli — done
- The pull request Entoli opens is titled "Entoli: voice menus for this app" and starts with the Entoli logo (served from `APP_URL/entoli-mark.svg`). Commits and the PR come from the Entoli GitHub App, so they carry the App's name and avatar (set the Entoli mark as the App's logo in GitHub's App settings).
- **Approve and add to my code** (Integrate tab, behind a confirm dialog) or say **"approve and merge"** (always asks for a yes): Entoli squash-merges its own pull request into the default branch. It refuses a pull request whose branch is not `entoli/…`, one GitHub cannot merge cleanly, a closed one, or one already merged.
- Test: the whole approve path against a scripted GitHub (refusals, merge, merged once).

## Launch step 8 — Entoli shows itself; voice on every page; style presets — done
- **Guided tour, spoken by Entoli** (`components/Tour`, `lib/tour.ts`): "Let Entoli show you" on the site, "Show me around" on the dashboard, or say "show me around" anywhere. Entoli talks, spotlights what it is talking about, and **navigates by itself** across pages (dashboard → the person's own app's Studio → Map → Billing), using the app's name. Next / Back / Pause / Stop by click, arrow keys, Escape, or by voice ("next", "stop the tour"). Uses the browser's own voice (free); moves on by itself when it has finished speaking.
- **Voice on every page**: the account bar is now on every dashboard page outside an app (apps, Billing, Admin) with "my apps", "new app", "subscribe", "manage my subscription", "buy tokens"; inside an app, "back to my apps".
- **Style presets**: Entoli, Midnight, Soft, Bold, Ocean, Mono, as a small gallery on the Style page and as chips in the Studio's style step, or "pick a style midnight". Or keep "Use my app's style". Plain-word tweaks still apply on top.
- Checked in a real browser: both tours end to end (including the voice "next" and "stop the tour"); tests for presets and the new voice commands.

## Launch step 9 — sandbox polish, download anything, the economics, docs for agents — done
- **Sandbox**: one status line (Not running / Starting… with the current step / Running / It did not start, with the reason in plain words), **Test the menus**, Restart, Stop; your app in a **phone** or a **desktop** window with the map's screens one tap away; results as two numbers (screens reached, menus understood) and only what needs fixing; logs folded under Details. Checked end to end in a real browser.
- **Download**: every app downloads as one zip (Integrate page, the Studio's Ship step, or "download my code"): the skill, approved changes at their real paths, pending ones under `pending/`, a short README. Projects download their full file set.
- **Economics** (`lib/credits.ts`, `docs/ECONOMICS.md`): a token is worth price ÷ tokens per month ($0.00245); each action is priced from its estimated cost × a 2.5× margin, rounded up; free things cost 0 and leave no row. The earlier placeholder prices were below cost for model work (a full model review was 50 tokens ≈ $0.12 for about $0.60 of cost); it is now 613. Tunable without code: `ENTOLI_COST_ASSUMPTIONS`, `ENTOLI_COSTS`, `ENTOLI_MARGIN`, prices and grants. A test fails if anything sells below cost × margin.
- **Docs for another AI**: `AGENTS.md` (map of the repo, the rules that must not break, how to run and check) and `docs/ECONOMICS.md`. Kept short on purpose.

## Launch step 10 — day/night, three tiers, About, the animated Studio, an English voice — done
- **Day / night**: a ☾/☀ button on the website, dashboard and docs; follows the system until chosen, remembered in this browser, applied before the page paints (no flash).
- **Pricing tiers** (account-level, on the website, `/pricing` and Billing): **Layer 1 · Skill** $49/month, 20,000 tokens; **Layer 2 · Skill + integration** $299/month, 120,000 tokens; **Teams · We do it for you** from $2,500 once, then Layer 2 (a paid request: "Talk to us"). Stripe: the existing `entoli_l1_monthly` / `entoli_l2_monthly` prices; the tier is read from the subscription, monthly grants follow it. Layer 2 apps need the Layer 2 tier (the New-app dialog says so, with an upgrade link; the server refuses). Fixed on the way: new apps always got the Layer 2 plan, whatever the subscription.
- **About** (`/about`): ἐντολή, "Greek for 'a command'. The chevron is the command line; the bars are a voice. Lime is only for voice and action.", the mark and the colours. The brand section left the main page; the hero's ἐντολή links to it; "about" by voice opens it.
- **The Studio phone animates**: "Book Maya for Friday at 3pm" → the confirmation card ("Say yes to confirm") → "Yes" → "✓ Booked · Undo", on a 10-second loop (bubbles slide in fully opaque; still under reduced motion). Theme-aware in night mode.
- **English, natural voice**: the tour and the SDK now pick an **English** voice whatever the computer's language (a French Windows was speaking French), preferring natural ones ("Natural", "Online", Google's, Apple's premium). For members, with `OPENAI_API_KEY`, the tour speaks through **OpenAI text-to-speech** (`/api/voice/speak`, `gpt-4o-mini-tts`, 5 tokens a line), falling back to the browser's voice otherwise.
- **Billing, calmer**: the tiers, the balance, "What uses tokens?" in a dialog, the last 5 entries with "Show all".
- Checked in a real browser (tiers, animation, night mode remembered, About, both tours); accessibility audit clean on 25 pages × 2 widths; all tests green.

## Launch step 11 — sign in without GitHub, the tab logo, categories, a full run as a user — done
- **Admin access code** (`ENTOLI_ADMIN_CODE`, 16+ characters): the sign-in page takes it and signs in as the admin, to test a deployment before GitHub sign-in is set up. Unset it once GitHub works.
- **"Ask Entoli" only for people signed in**: visitors see the site without the bar.
- **The Entoli mark in the browser tab.**
- **App categories you can change**: the interview shows the kind of app as a picker (or "set the category to game"); answers are kept, the open questions follow. Every one of the 16 categories is tested with a made-up app.
- **Full run as a user** (`docs/E2E_RUN.md`): five apps (existing, rebuild, idea, two fake ones) through every step, and the fixes it led to: features from a description without a model, monorepo folders, the SDK served by Entoli until it is on npm, sandboxes for monorepo apps, no second bar, projects counted as integrated.

## Launch step 12 — "this app is a game", the Setup checklist, every app passing in the sandbox — done
- **Statements by voice**: a sentence shaped like a statement ("this app is a game") starts an act when the skill declares that statement as a trigger (3+ words, an act that stays inside the app). Remarks no act declared still start nothing; nothing that leaves the app is started by a statement (SDK, tested both ways).
- **Admin → Setup checklist** (or "what is missing"): what this deployment has and what is missing, in go-live order, from its settings (never their values). `docs/SETUP.md` updated (access code, migrations, the SDK served by Entoli).
- **Access-code sign-in is capped**: 10 tries per address every 15 minutes, 50 an hour.
- **An app's own `entoli.skill.json` is kept** when its code is read; the menu test checks what is shipped. Third full run as a user: every step passes; every app reaches all its screens and understands every menu in the sandbox.
- Production build passes; accessibility clean on 26 pages × 2 widths; usability checks green.

## Launch step 13 — the website, polished for visitors — done
- **Hero**: the promise on the left, the animated booking phone on the right (the voice demo visitors see, now that "Ask Entoli" is for people signed in); a quiet line on what it works with (React, Next.js, Vue, Svelte, Angular, plain HTML, or an idea).
- **The Studio** shows a still of the interview (the question, the category, the understanding bar). **Safe by design** (asks first, can be undone, your code only with your yes) replaces "Integrate, your way". A closing "Bring your app." before the footer. Less empty space between sections.
- **Phone header** no longer cut off (section links hide under 760px; they are in the footer). Public pages say "Open Entoli" (not "Dashboard" to people signed out); About in every footer.
- **Sign-in page**: with only the access code, visitors read that sign-in opens very soon, and the team signs in with the code; with GitHub, the code is folded away.
- **Sharing**: a share card (the mark, "Your app, by voice.") and page metadata for links.
- The tour and the site's voice follow the new sections; prices are described as the three tiers.
- Checked: accessibility clean for visitors (home, sign-in, About, Pricing; day and night; desktop and phone) and signed in (26 pages × 2 widths); usability checks green; all tests pass.

## Launch step 14 — the dashboard, polished — done
- **Apps list**: each card shows how far the app is (the Studio's own progress), what comes next ("Next: Tell Entoli about it", "Connect a repository"), the kind of app and the layer. A search field appears past six apps.
- **Studio**: a finished step says what it came to ("7 features · 1 screen", "53% · Productivity", the style's name, "Built in").
- **Billing**: your balance first (with "What uses tokens?" beside it), then the plans. History names the app ("Start a sandbox: Fieldnotes"), not an internal label.
- **Phone header**: Apps, Billing, Admin, Docs move to their own row instead of being cut off.
- **Integrate**: one short card, "Prepare the changes": the features, then one Options line that says the choices (open it to change them). Defaults follow the app: its layer, its mode, and the style picked in the Studio (it used to default to Entoli's look and drop that style). "external" reads "asks first".
- **Keys**: three short cards (App key, Allowed sites, Your coding agent), explanations behind ⓘ, "No keys yet" instead of an empty table.
- Short pages keep the footer at the bottom of the screen.
- Checked: accessibility clean (26 pages × 2 widths), usability checks green, no page errors, all tests pass.

## Launch step 15 — everything else, polished and made true — done
- **No command that fails**: the SDK is installed from the address Entoli serves (analysis plan, docs, agent instructions, the download's README); the `npx entoli …` and `npx entoli-test` commands (not on npm yet) are gone from the docs and the Tests page, which point at the dashboard instead.
- **Analysis plan**: an app that already loads @entoli/sdk and has its own skill is "Already integrated" (no add-and-wire steps for features its code already runs); the monorepo warning only appears for packages the sandbox really cannot install.
- **Usage** speaks tokens: tokens this app used this month, AI answers, voice, the voice tool; the old per-app dollar estimate is gone (the model's real cost stays visible to admins).
- **Admin**: every admin is shown as admin (∞ tokens), including the access-code and local accounts; no "Give access" for them.
- **Calmer**: Knowledge's form opens in a dialog; Analysis, Skill and Tests open with one line, details behind ⓘ; "Read my code" everywhere (no more "Analyze").
- Checked: accessibility clean (26 pages × 2 widths), usability checks green, all tests pass (web 210, analyzer 36).

## Launch step 16 — the static page, brought up to date — done
- `site/index.html` (served at `/classic`, or deployable alone) told the old story: "Give your app a mind", three layers, per-app prices ($0 / $49 / $299 per app, $0.015 a turn, Managed). It is now the live home page in one self-contained file (19 kB instead of 62 kB): the hero with the animated booking phone, How it works, Text or voice, Two depths, the Studio, Safe by design, the three tiers, Bring your app. Day/night shared with the rest of Entoli; links go to the app (`data-app` when deployed alone).
- The build copies it as it is; the old Ask bar wiring for it (`site-entoli.js`, `site.skill.json`) is gone.
- Checked: no accessibility violations (day, night, phone), no sideways scrolling, no page errors.

## Launch step 17 — one price — done
- **One subscription: $299 a month, 120,000 tokens.** Layer 1 or Layer 2 is a choice per app, at the same price (Layer 2 spends more tokens: a deeper interview, AI answers). **Teams**: from $2,500 once, then the subscription. Packs unchanged (10,000 tokens for $25).
- Code: one checkout price (`entoli_l2_monthly`), one monthly grant, every subscriber may build Layer 2 apps; apps of subscribers get every feature whatever their layer. A token is now worth $299 / 120,000 = $0.00249, so action prices moved by a token or two (still ≥ cost × 2.5, enforced by a test).
- Everywhere it shows: home page, /pricing, Billing (balance, then the two plans, "Subscribe"), the New app dialog ("With the subscription"), the site's voice answers and tour, the static page, ECONOMICS, SETUP, LAUNCH_PLAN, `.env.example`, the Stripe setup script's product names.

## Launch step 18 — three layers, two voices, the layers acted out — done
- **Layer 1 · Menus**: Entoli runs some features (a calendar, a menu), on the device. **Layer 2 · Deep**: the AI is woven into the app; without it the app works, but only partly. **Layer 3 · Full control**: the AI runs the app (navigation, access, everything); people just speak. Chosen per app, all in the one plan; deeper layers take more tokens (an interview turn 1×, 2×, 3×).
- **Base or Max**: Base, people speak (or type) and it acts; Max, it also speaks back. Layers 2 and 3 always have a voice (text only is Layer 1).
- SDK: `L3` layer, `max` mode (only Max speaks back; Base is quiet), a skill on Layer 2 or 3 in text mode is refused; on Layer 3 the AI answers every feature by default. Web: `apps.voice` (migration 0018), the New app dialog (three layers, three voices), integration questions, Studio and apps list labels, Map ("AI answers" / "On the device" / "Off" per feature), progress and interview depth, the Studio's voice commands.
- **The layers acted out**: three animated phones (Layer 1 fills one calendar slot; Layer 2 proposes, you pick, it books and tells Maya; Layer 3 moves through Calendar, Reminders and Maps by itself). The hero phone plays them in turn with Layer 1/2/3 chips; the "Three layers" section shows all three with their explanation. Same on the static page. Still under reduced motion.
- Website copy, tour, the site's voice answers, docs (Quickstart, Safety), ECONOMICS follow. Checked: tests (SDK 77, web 213), accessibility clean (26 pages × 2 widths, and the static page in day, night and phone), usability checks green.

## Launch step 19 — Layer 3, first version: one sentence, a plan, under the contract — done
- **SDK**: on Layer 3 one sentence may become a plan (up to 8 declared features, in order). From the AI (`steps` in its answer, each checked like a single choice; a plan from the AI always waits for a yes) or, without a model, from the device (split into clauses; only when every clause is understood). The plan is one card under the strictest contract of its steps (blocked, exact with one fingerprint for every step, yes, or the visible pause); missing details are asked step by step; the steps run in order, each on its own screen (`navigate`); it stops at the first failure and says what ran; one Undo takes back every step, last first. The card shows a checklist that ticks. Layers 1 and 2 are unchanged.
- **Server**: `/api/intent` asks the model for a plan when the app is published on Layer 3 (and only then), and admits each step like a single choice.
- **Studio**: the phone preview plans on Layer 3 apps and uses the app's voice (Max speaks); starter apps navigate between screens.
- Checked: SDK tests for every rule (order and screens, undo all in reverse, exact plans, AI plans wait for a yes and drop undeclared steps, step questions, failures, strict local planning, Layer 2 never plans); server tests (plan admitted step by step; Layer 2 apps never asked for a plan); a real browser: "book a table and order a taxi" on a Layer 3 app → one exact card with two steps → both ran, one receipt.
- Plan for the three layers, and what comes next: `docs/LAYERS.md`.

## Launch step 20 — Layer 3, second version: results between steps, questions, roles, briefs, plan checks, undo by voice — done
- **Results between steps**: "find a free slot, then book it" (a missing detail after a lookup comes from its result; the AI writes `@1.time`); resolved and checked when the step runs, never into an exact step; stops honestly when the lookup found nothing.
- **The AI asks, then carries on**: one question when unclear; the answer goes back with the conversation; the plan follows on the same card.
- **Roles** (ChoreMaxx: a child asks, a parent says yes): `roles.ask` / `roles.approve` per feature in the skill (validated); a child's yes sends the request (`requestApproval`), the card waits, the parent's device runs it with `approve()` after checking again.
- **Briefs**: `brief({ say, steps })` and `briefFrom(facts)` (the AI writes it from the app's facts); a plan that waits for a yes; Max says it.
- **Sandbox tests plans** on Layer 3 apps (two features in one sentence → one plan with both steps). It found a real bug at once: apps started from an idea shipped their own skill file on Layer 1 text, whatever was chosen; fixed (the file now carries the chosen layer and voice).
- **"Undo all of that"** by voice; lookups never block undoing a plan.
- Checked: SDK 94 tests, web 220, tester 6; in a real browser, a Layer 3 app: two-step plan ran, "undo all of that" undid both; the sandbox reported 4/4 (three features and the plan).

## Launch step 21 — approvals, scheduled briefs, roles in the Studio, plan feedback — done
- **Approvals page** per app (migration 0019): requests from the app (`POST /api/approvals`, app key, declared features only), Yes / No in the dashboard, picked up by the app (`GET /api/approvals`, `syncApprovals()` in the SDK; approved run on the device, re-checked; declined said). The SDK sends requests there by itself when it has an app key.
- **Briefs on a schedule**: `briefEvery({ hours, facts })` in the SDK.
- **Roles from the Studio**: "Who" per feature on the Map; a roles question in the interview on Layers 2 and 3.
- **Plan feedback**: the phone preview suggests a two-feature sentence on Layer 3 apps; "Works" on it counts towards 100%.
- Checked: SDK 96 tests, web 222; in a real browser: an app's request appeared, "Yes" handed it back, the Map saved roles, the preview shows the plan row.

## Launch step 22 — parent approvals in the app, briefs written by Entoli on a schedule — done
- **Parent approvals in the app**: `pendingApprovals()` and `decideApproval()` in the SDK; the bar lists waiting requests with Yes and No, or "yes"/"no" by voice when one waits. `POST /api/approvals/decide` checks the role is an approver and decides once; a yes runs on the parent's device.
- **Scheduled briefs**: `POST /api/briefs` (facts from the app), `GET /api/briefs?since=` (`pickUpBrief()`), and an hourly job (`/api/cron/briefs`) that fetches facts from the address set on the Approvals page at the chosen hour (public https only, names resolving to private addresses refused). Migration `0020_briefs` must be applied on deploy.
- Checked: SDK 98 tests, web 226, production build.

## Launch step 23 — the website, brought up to date for launch — done
- **Docs**: a Layer 3 page (plans, roles, approvals on a parent's phone, briefs from the device, the server or a schedule); old per-plan wording ("on the L2 plan", "on L1") gone from the Quickstart and Integrate-by-voice pages; the skill format's roles row points to approvals kept by Entoli.
- **Terms and privacy**: one subscription with tokens, Teams billed once, no refunds of paid periods except where the law requires; what approvals and briefs keep; Neon or Supabase; a contact address from `CONTACT_EMAIL` (new on the Setup checklist). Still marked as drafts for counsel.
- **Search engines**: `robots.txt` (dashboard, APIs and sign-in excluded) and `sitemap.xml` for the public pages, from `APP_URL`.
- **The site's voice**: prices name the three layers; a new answer on approvals and briefs.
- Checked: web 226 tests, accessibility clean (28 pages × 2 widths, the new Layer 3 page and the Approvals tab included), the brief schedule form in a browser (a private address refused, a public one saved), production build.

## Static site
`site/` is the home page as one static file, served at `/classic` (also deployable alone: Root Directory `site`, Framework Other; see `site/README.md`).
