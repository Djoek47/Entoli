# Full run as a user — 29 November 2026

Entoli was used the way a person would use it, in a real browser (Chromium, Playwright), against the local dev server, signed in with the admin access code. **No keys** for Claude, OpenAI, Stripe or the GitHub App: this is what works before they are set.

## Five apps, five ways in

| App | How it started | Kind (category) | Features | Understanding after a few answers |
|---|---|---|---|---|
| Fieldnotes | **Existing app** — a real repository, `Djoek47/entoli#examples/notes-app` | Productivity | 7 (read from the code) | 53% |
| Fieldnotes Rebuilt | **Rebuild** of that repository (the original is kept) | Productivity | 7 | 34% |
| Corner Barber | **An idea** — "a booking app for a barber shop…" | Booking | 6 (read from the description) | 61% |
| Tile Tumble | **Fake app** — a puzzle game | Game, then changed to Education by hand | 4 | 43% |
| Sole Shop | **Fake app** — a sneaker shop | Online store | 4 | 32% |

Plus, in the test suite: one made-up app for **every one of the 16 categories**, each recognised as the right kind and interviewed to the end (`test/categories.test.ts`).

## Step by step

| Step | Result |
|---|---|
| Sign in (access code) | ✓ wrong code refused, right code → dashboard as admin |
| Signed out | ✓ no "Ask Entoli" on the site; the dashboard asks to sign in |
| Create the app (each way) | ✓ all five open on the Studio |
| Read the code | ✓ the real repository is downloaded and mapped (React/Vite, 7 features); ideas get their features from the description |
| Interview, typed | ✓ questions fit the kind of app; the bar fills; the category is shown and can be changed (answers kept, questions follow) |
| Style | ✓ a preset applies |
| Integrate | ✓ existing app and rebuild: changes prepared at the right paths, one approved, pull request ready. Projects from an idea: built in from the first file, the Studio says so |
| Sandbox | ✓ idea apps run: **6/6** (barber) and **4/4** (store) menus understood, every screen reached |
| Phone preview + feedback | ✓ every app: a spoken/typed command runs in the phone; "Works" raises the progress bar (e.g. 53% → 68%) |
| Download | ✓ every app downloads as a zip |
| Page errors in the browser | none |

## What the run found, and what was fixed

1. **Ideas without a model had no features** (0 features: nothing to try). Now the features are read from the description itself ("book an appointment, pick a time slot, reschedule or cancel" → four features), carefully: paying, sending and deleting ask first.
2. **An app inside a monorepo folder could not be integrated** ("could not find the app entry"): the folder was ignored. Fixed for the entry, the feature files and the sandbox.
3. **`@entoli/sdk` is not on npm**, so every integrated app would fail to install after merging. Entoli now serves the SDK itself (`/sdk/entoli-sdk-0.1.0.tgz`) and integrations point there; set `ENTOLI_SDK_SPEC=^0.1.0` once it is published.
4. **The sandbox could not start apps from a monorepo** (shared `tsconfig` outside the folder, the SDK from the workspace). Both handled now.
5. **An app that already has Entoli would get a second bar.** Now left as it is, with a note.
6. **Projects from an idea were told to "connect a repository first"** at Integrate. They are integrated from the first file; the Studio says so and the progress counts it.
7. **Admins hit the hourly sandbox cap while testing**, with a message that said "at once". Admins have no cap now; the message says what the limit is.

The notes example now also runs outside the monorepo (checked: built alone with the SDK from Entoli's tarball; typing "new note buy film rolls" in its bar created the note).

## Third run — after the fixes

Same five apps, same steps, plus saying **"this app is a marketplace"** to the bar (the category changed). Every step passed. In the sandbox, every app now reaches **100% of its screens** and understands **every menu**: notes app 5/5, barber 6/6, game 4/4, store 4/4.

Two more fixes came out of it:

8. **An app that already has its own `entoli.skill.json` lost it**: reading the code replaced it with a draft whose feature names did not match the handlers in the code (0 of 7 menus understood). Entoli now keeps the app's own skill: its code is wired to it.
9. **The menu test checked features that were not shipped** (settings, which Layer 1 leaves out). It now tests the skill as integrated.

## What needs keys (not testable here)

- **Claude** (`ANTHROPIC_API_KEY`): the deep code review, a smarter interview, wiring each feature into its own file (without it: the skill, theme and bar are prepared; each file is listed as needing the model).
- **GitHub App**: opening the pull request on an `entoli/…` branch and merging it. Tested against a scripted GitHub in the test suite.
- **Stripe**: paying. Tested with Stripe's own fixtures in the test suite.
- **OpenAI**: the natural voice for members.

## Known

- ~~Saying "this app is a game" was read as a remark.~~ Fixed: a statement the skill declares as a trigger (3+ words, an act that stays inside the app) now counts as a request.
- The sandbox runs the repository's default branch: changes on other branches are not seen until merged.
