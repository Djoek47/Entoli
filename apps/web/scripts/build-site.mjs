// Builds public/: the SDK browser bundle and tarball, and the static page (site/index.html at the repo root,
// copied as it is to public/site.html, served at /classic). Also builds the packages the app imports.
import { execSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const web = join(here, '..');
const root = join(web, '..', '..');
const sdk = join(root, 'packages', 'sdk');
const pub = join(web, 'public');
mkdirSync(pub, { recursive: true });

if (!process.env.ENTOLI_SKIP_SDK_BUILD || !existsSync(join(sdk, 'dist', 'entoli.min.js'))) {
  execSync('pnpm run build', { cwd: sdk, stdio: 'inherit' });
}
// The analyzer runs inside the API (M4); Next imports its built output.
const analyzer = join(root, 'packages', 'analyzer');
if (!process.env.ENTOLI_SKIP_SDK_BUILD || !existsSync(join(analyzer, 'dist', 'index.js'))) {
  execSync('pnpm run build', { cwd: analyzer, stdio: 'inherit' });
}
const design = join(root, 'packages', 'design');
if (!process.env.ENTOLI_SKIP_SDK_BUILD || !existsSync(join(design, 'dist', 'index.js'))) {
  execSync('pnpm run build', { cwd: design, stdio: 'inherit' });
}
const tester = join(root, 'packages', 'tester');
if (!process.env.ENTOLI_SKIP_SDK_BUILD || !existsSync(join(tester, 'dist', 'index.js'))) {
  execSync('pnpm run build', { cwd: tester, stdio: 'inherit' });
}
copyFileSync(join(sdk, 'dist', 'entoli.min.js'), join(pub, 'entoli.min.js'));
// The SDK as an npm tarball, served at /sdk/entoli-sdk-<version>.tgz: what integrated apps install (see lib/sdk-spec.ts).
mkdirSync(join(pub, 'sdk'), { recursive: true });
execSync(`npm pack --silent --pack-destination ${JSON.stringify(join(pub, 'sdk'))}`, { cwd: sdk, stdio: 'inherit' });

const html = readFileSync(join(root, 'site', 'index.html'), 'utf8');
writeFileSync(join(pub, 'site.html'), html);
console.log(`site: public/site.html (${(html.length / 1024).toFixed(0)} kB) + SDK bundle and tarball`);
