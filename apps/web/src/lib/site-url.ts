/** The site's public address: APP_URL, else Vercel's production address, else local. */
export function siteUrl(env: Record<string, string | undefined> = process.env): string {
  return (env.APP_URL || (env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3000')).replace(/\/$/, '');
}
