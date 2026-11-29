import { afterEach, describe, expect, it } from 'vitest';
import { withDependency } from '@/lib/integration';
import { withLocalSdk } from '@/lib/sandbox-boot';
import { sdkSpec, SDK_TARBALL } from '@/lib/sdk-spec';

const env = { ...process.env };
afterEach(() => { process.env = { ...env }; });

describe('where apps get @entoli/sdk', () => {
  it('from Entoli\'s own site until it is on npm, or what ENTOLI_SDK_SPEC says', () => {
    process.env.APP_URL = 'https://entoli.example/';
    delete process.env.ENTOLI_SDK_SPEC;
    expect(sdkSpec()).toBe(`https://entoli.example/sdk/${SDK_TARBALL}`);
    expect(JSON.parse(withDependency('{"name":"a","dependencies":{"react":"18"}}')!).dependencies['@entoli/sdk']).toBe(`https://entoli.example/sdk/${SDK_TARBALL}`);
    process.env.ENTOLI_SDK_SPEC = '^0.1.0';
    expect(sdkSpec()).toBe('^0.1.0');
  });

  it('a sandbox installs the SDK from a local copy, even from workspace:*', async () => {
    const files = [{ path: 'package.json', content: '{"name":"n","dependencies":{"@entoli/sdk":"workspace:*","react":"18"}}' }];
    expect(await withLocalSdk(files)).toBe(true);
    expect(JSON.parse(String(files[0]!.content)).dependencies['@entoli/sdk']).toBe(`file:./.entoli/${SDK_TARBALL}`);
    expect(files.some((f) => f.path === `.entoli/${SDK_TARBALL}` && f.content.length > 1000)).toBe(true);
  });
});
