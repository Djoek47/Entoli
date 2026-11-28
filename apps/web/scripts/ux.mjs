// Dashboard behaviour, checked in a real browser: the add-an-app chooser, working states,
// the checklist, self-saving selects, and the phone layout.
//
//   pnpm --filter @entoli/web dev        # in one terminal (local, no keys needed; Analyze reads a public GitHub repo)
//   pnpm --filter @entoli/web ux         # BASE_URL=http://localhost:3000 by default
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const S = process.env.SHOTS_DIR || join(tmpdir(), 'entoli-ux');
mkdirSync(S, { recursive: true });
const B = process.env.BASE_URL || 'http://localhost:3000';
const ok = (c, m) => { if (!c) throw new Error('FAILED: ' + m); console.log('✓', m); };
await (async () => {
  const b = await chromium.launch(process.env.ENTOLI_CHROMIUM_PATH ? { executablePath: process.env.ENTOLI_CHROMIUM_PATH, args: ['--no-sandbox'] } : {});
  const page = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  await page.goto(B + '/dashboard'); await page.waitForTimeout(800);
  // modes: only the relevant fields
  ok(await page.locator('input[name=repo]').isVisible() && !(await page.locator('textarea[name=description]').count()), 'connect mode: repository field, no description');
  await page.click('text=Start from empty'); 
  ok(await page.locator('textarea[name=description]').isVisible() && !(await page.locator('input[name=repo]').count()), 'empty mode: description and template, no repository');
  await page.click('text=Copy and rebuild');
  ok(await page.locator('input[name=repo]').isVisible() && await page.locator('button:has-text("Copy and start")').isDisabled(), 'rebuild mode: needs the original before it can start');
  await page.fill('input[name=repo]', 'not a repo');
  ok((await page.locator('.field-err').innerText()).includes('owner/name'), 'bad repository is explained as you type');
  await page.fill('input[name=repo]', 'acme/mono#apps/web-shop');
  ok((await page.inputValue('input[name=name]')) === 'Web Shop', 'name suggested from the folder');
  ok((await page.locator('.field-hint').first().innerText()).includes('folder apps/web-shop'), 'shows how it read the repository');
  // connect: create an app
  await page.click('text=Connect a repository');
  await page.fill('input[name=repo]', 'Djoek47/entoli#examples/notes-app');
  await page.fill('input[name=name]', 'UX check');
  await page.click('button:has-text("Create the app")');
  await page.waitForURL(/\/map/);
  ok(true, 'created, landed on the map');
  ok((await page.locator('.tabs a').allInnerTexts()).join(',') === 'Analyze,Map,Knowledge,Skill,Design,Integrate,Sandbox,Test,Keys,Usage,Billing', 'tabs in workflow order, no Project tab for a repo app');
  // analyze with the pending state visible
  await page.goto(page.url().replace(/map$/, 'analyze'));
  const btn = page.locator('button:has-text("Analyze")');
  await btn.click();
  await page.waitForSelector('text=Recognised', { timeout: 120000 });
  ok(true, 'analysis ran and recognised the app');
  // checklist: collapsed after 2 steps, toggle remembered
  await page.goto(page.url().replace(/analyze$/, 'map')); await page.waitForTimeout(600);
  ok(await page.locator('.checklist ol').isHidden(), 'checklist collapsed to a progress strip once under way');
  await page.click('.checklist button'); ok(await page.locator('.checklist ol').isVisible(), 'all steps on request');
  await page.reload(); await page.waitForTimeout(600);
  ok(await page.locator('.checklist ol').isVisible(), 'remembered after reload');
  await page.click('.checklist button');
  // layer select saves itself
  const sel = page.locator('select[aria-label^="Layer for"]').first();
  const actName = (await sel.getAttribute('aria-label')).replace('Layer for ', '');
  ok(!(await page.locator('tr:has(select) button:has-text("Set")').count()), 'no Set button needed with JavaScript');
  await sel.selectOption('off');
  await page.waitForTimeout(2500);
  await page.reload(); await page.waitForTimeout(600);
  ok((await page.locator(`select[aria-label="Layer for ${actName}"]`).inputValue()) === 'off', `choosing "off" saved ${actName} by itself`);
  await page.screenshot({ path: `${S}/ux-map.png`, fullPage: true });
  // phone
  const m = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await m.goto(page.url()); await m.waitForTimeout(800);
  ok(await m.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'no sideways scrolling on a phone');
  ok(await m.evaluate(() => getComputedStyle(document.querySelector('table.rtable tr')).display === 'block'), 'acts table stacks into cards on a phone');
  await m.screenshot({ path: `${S}/ux-phone-map.png`, fullPage: true });
  await m.goto(B + '/dashboard'); await m.waitForTimeout(600);
  await m.screenshot({ path: `${S}/ux-phone-dashboard.png`, fullPage: true });
  await page.goto(B + '/dashboard'); await page.waitForTimeout(600);
  await page.screenshot({ path: `${S}/ux-dashboard.png`, fullPage: true });
  await b.close();
  console.log(`\nScreenshots in ${S}`);
})().catch((e) => { console.error(e.message.slice(0, 400)); process.exit(1); });
