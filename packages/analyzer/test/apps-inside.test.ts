import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { appsInside, planFor } from '../src/inspect';

describe('a repository of several apps', () => {
  it('lists each app and says which one to connect', async () => {
    const root = mkdtempSync(join(tmpdir(), 'many-'));
    const app = (dir: string, deps: Record<string, string>) => { mkdirSync(join(root, dir), { recursive: true }); writeFileSync(join(root, dir, 'package.json'), JSON.stringify({ scripts: { dev: 'x' }, dependencies: deps })); };
    app('apps/web', { next: '16.0.0', react: '19.0.0' });
    app('apps/mobile', { expo: '54.0.0', 'react-native': '0.80.0' });
    writeFileSync(join(root, 'README.md'), '# Many');
    expect(appsInside(root).map((a) => [a.dir, a.support])).toEqual([['apps/mobile', 'none'], ['apps/web', 'full']]);
    const plan = await planFor(root);
    expect(plan.profile.label).toBe('A repository of 2 apps');
    expect(plan.steps[0]!.detail).toContain('Connect it as owner/name#apps/web.');
  });

  it('a normal app is not a collection', () => {
    const root = mkdtempSync(join(tmpdir(), 'one-'));
    writeFileSync(join(root, 'package.json'), '{}');
    expect(appsInside(root)).toEqual([]);
  });
});
