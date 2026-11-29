import { describe, expect, it } from 'vitest';
import { fileURLToPath } from 'node:url';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { planFor } from '../src/index.js';

const notes = fileURLToPath(new URL('../../../examples/notes-app', import.meta.url));

describe('the plan for an app that already has Entoli', () => {
  it('says it is integrated, and does not ask to add or wire anything', async () => {
    const p = await planFor(notes, { ai: false });
    expect(p.steps.map((s) => s.title)).toEqual(['Already integrated', 'Try it']);
    expect(p.steps[0]!.detail).toMatch(/own entoli\.skill\.json/);
    expect(p.caveats.join(' ')).not.toMatch(/monorepo/); // only @entoli/sdk comes from the workspace, and the sandbox handles it
  });

  it('a new app is told where to install the SDK from', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'entoli-plan-'));
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'shop', scripts: { dev: 'vite' }, dependencies: { react: '^19.0.0', vite: '^5.0.0' } }));
    writeFileSync(join(dir, 'package-lock.json'), '{}');
    mkdirSync(join(dir, 'src'));
    writeFileSync(join(dir, 'src', 'main.tsx'), "import { createRoot } from 'react-dom/client';\ncreateRoot(document.getElementById('root')!).render(<button onClick={() => {}}>Add to cart</button>);\n");
    const p = await planFor(dir, { ai: false, sdkInstall: 'https://entoli.example/sdk/entoli-sdk-0.1.0.tgz' });
    expect(p.steps[0]).toMatchObject({ title: 'Add the SDK' });
    expect(p.steps[0]!.detail).toMatch(/https:\/\/entoli\.example\/sdk\/entoli-sdk-0\.1\.0\.tgz/);
  });
});
