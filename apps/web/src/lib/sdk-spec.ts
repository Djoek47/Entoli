/**
 * Where an integrated app installs @entoli/sdk from.
 *
 * Until the SDK is on npm, Entoli serves it itself as a tarball (built into public/sdk/ by scripts/build-site.mjs),
 * and package.json points at that URL: npm, pnpm and yarn all install from a tarball URL. Once it is published, set
 * ENTOLI_SDK_SPEC=^0.1.0 and new integrations use the registry instead.
 */
import sdkPkg from '../../../../packages/sdk/package.json';

export const SDK_VERSION: string = sdkPkg.version;
export const SDK_TARBALL = `entoli-sdk-${SDK_VERSION}.tgz`;

function siteUrl(): string | null {
  const u = process.env.APP_URL || process.env.AUTH_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '');
  return u ? u.replace(/\/$/, '') : null;
}

/** The dependency spec written into the app's package.json. */
export function sdkSpec(): string {
  if (process.env.ENTOLI_SDK_SPEC) return process.env.ENTOLI_SDK_SPEC;
  const site = siteUrl();
  return site ? `${site}/sdk/${SDK_TARBALL}` : `^${SDK_VERSION}`;
}
