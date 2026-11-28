import type { NextConfig } from 'next';

const config: NextConfig = {
  // The original long exploratory page stays reachable at /classic.
  async rewrites() {
    return { beforeFiles: [{ source: '/classic', destination: '/site.html' }], afterFiles: [], fallback: [] };
  },
  async headers() {
    return [{ source: '/(.*)', headers: [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'X-Frame-Options', value: 'DENY' },
    ] }];
  },
  serverExternalPackages: ['@electric-sql/pglite', 'typescript', '@entoli/analyzer', '@entoli/tester', '@entoli/design', 'playwright', 'playwright-core'],
};
export default config;
