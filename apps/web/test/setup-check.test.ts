import { describe, expect, it } from 'vitest';
import { readiness, setupChecks } from '@/lib/setup-check';

const byId = (env: Record<string, string>) => Object.fromEntries(setupChecks(env).map((c) => [c.id, c.status]));

describe('the setup checklist', () => {
  it('a fresh deployment: sign-in, database, payments and the model are to do', () => {
    const s = byId({ NODE_ENV: 'production' });
    expect(s).toMatchObject({ signin: 'missing', secret: 'missing', db: 'missing', stripe: 'missing', claude: 'missing', githubApp: 'missing', url: 'missing' });
    expect(readiness(setupChecks({ NODE_ENV: 'production' })).ready).toBe(false);
  });

  it('a finished deployment on Vercel is ready', () => {
    const env = { NODE_ENV: 'production', VERCEL: '1', AUTH_GITHUB_ID: 'a', AUTH_GITHUB_SECRET: 'b', AUTH_SECRET: 'c', ADMIN_LOGINS: 'me', DATABASE_URL: 'postgresql://u:p@x.pooler.supabase.com:6543/postgres', APP_URL: 'https://e.x', STRIPE_SECRET_KEY: 'sk', STRIPE_WEBHOOK_SECRET: 'wh', ANTHROPIC_API_KEY: 'k', GITHUB_APP_ID: '1', GITHUB_APP_SLUG: 'entoli', GITHUB_APP_PRIVATE_KEY: 'pk', CRON_SECRET: 'c', CONTACT_EMAIL: 'hi@e.x' };
    const r = readiness(setupChecks(env));
    expect(r).toMatchObject({ ready: true });
    expect(byId(env).voice).toBe('optional');
  });

  it('says to remove the access code once GitHub sign-in works', () => {
    const c = setupChecks({ ENTOLI_ADMIN_CODE: 'x'.repeat(20), AUTH_GITHUB_ID: 'a', AUTH_GITHUB_SECRET: 'b' }).find((x) => x.id === 'code')!;
    expect(c.status).toBe('warn');
    expect(c.next).toMatch(/remove ENTOLI_ADMIN_CODE/);
  });

  it('never shows a value', () => {
    const text = JSON.stringify(setupChecks({ ANTHROPIC_API_KEY: 'sk-ant-SECRET-123', STRIPE_SECRET_KEY: 'sk_live_SECRET' }));
    expect(text).not.toMatch(/SECRET-123|sk_live_SECRET/);
  });
});

describe('the checklist, by voice', () => {
  it('"what is missing" and "setup checklist" open it', async () => {
    const { Entoli } = await import('@entoli/sdk');
    const { HOME_SKILL } = await import('@/lib/home-skill');
    for (const t of ['what is missing?', 'setup checklist', 'go live']) {
      const e = new Entoli({ skill: HOME_SKILL, layer: 'L1', timers: { now: () => 0, set: () => 0, clear: () => {} } });
      e.register('home.setup', {}, () => {}, { undo: () => {} });
      expect((await e.hear(t, { channel: 'voice' })).act, t).toBe('home.setup');
    }
  });
});
