# Entoli: the static page

The same story as the live home page, in one HTML file: no build step, no keys, no scripts beyond the day/night switch.

- **On the live site** it is served at `/classic` (`apps/web/scripts/build-site.mjs` copies it to `public/site.html`).
- **On its own** (Vercel: Root Directory `site`, Framework Other): set `data-app` on `<html>` to the app's address, like `data-app="https://entoli.dev"`, so Sign in, Get started, About, Docs and Pricing go to the app.

Keep it in step with `apps/web/src/app/page.tsx` when the home page changes (sections, wording, the three tiers).
