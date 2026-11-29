import { describe, expect, it } from 'vitest';
import { detectLayout, dirFiles } from '@/lib/integration';
import { fileURLToPath } from 'node:url';

const repoRoot = fileURLToPath(new URL('../../..', import.meta.url));

describe('an app inside a monorepo', () => {
  it('finds the entry in its folder, with paths from the repository root', async () => {
    const l = await detectLayout(dirFiles(repoRoot), 'examples/notes-app/src/App.tsx');
    expect(l).toMatchObject({ kind: 'vite', entry: 'examples/notes-app/src/main.tsx', pkgDir: 'examples/notes-app' });
  });
});
