import { describe, expect, it } from 'vitest';
import { selfContainedTsconfigs } from '@/lib/sandbox-boot';

describe('an app from a monorepo, in a sandbox', () => {
  it('folds a tsconfig from outside its folder into its own', async () => {
    const files = [{ path: 'tsconfig.json', content: '{\n  // shared\n  "extends": "../../tsconfig.base.json",\n  "compilerOptions": { "jsx": "react-jsx", },\n  "include": ["src"]\n}' }];
    const changed = await selfContainedTsconfigs(files, async (p) => (p === '../../tsconfig.base.json' ? '{"compilerOptions":{"strict":true,"target":"ES2022"}}' : null));
    expect(changed).toBe(true);
    const cfg = JSON.parse(String(files[0]!.content));
    expect(cfg.extends).toBeUndefined();
    expect(cfg.compilerOptions).toMatchObject({ strict: true, target: 'ES2022', jsx: 'react-jsx' });
    expect(cfg.include).toEqual(['src']);
  });

  it('without the repository, drops the reference and keeps the app\'s own settings', async () => {
    const files = [{ path: 'tsconfig.json', content: '{"extends":"../../tsconfig.base.json","compilerOptions":{"strict":true}}' }];
    expect(await selfContainedTsconfigs(files, null)).toBe(true);
    expect(JSON.parse(String(files[0]!.content))).toEqual({ compilerOptions: { strict: true, jsx: 'react-jsx' } });
  });

  it('leaves a tsconfig that extends a file inside the app alone', async () => {
    const files = [{ path: 'tsconfig.json', content: '{"extends":"./tsconfig.base.json"}' }, { path: 'tsconfig.base.json', content: '{}' }];
    expect(await selfContainedTsconfigs(files, null)).toBe(false);
  });
});
