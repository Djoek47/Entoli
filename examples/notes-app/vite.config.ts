import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// Inside the Entoli monorepo the SDK is consumed from source, so the demo needs no separate build step.
// Anywhere else (a sandbox, a download) the installed @entoli/sdk package is used.
const sdk = (p: string) => fileURLToPath(new URL(`../../packages/sdk/src/${p}`, import.meta.url));
const fromSource = existsSync(sdk('index.ts'));

export default defineConfig({
  plugins: [react()],
  resolve: { alias: fromSource ? [
    { find: '@entoli/sdk/react', replacement: sdk('react.ts') },
    { find: '@entoli/sdk', replacement: sdk('index.ts') },
  ] : [] },
  test: { environment: 'jsdom' },
});
