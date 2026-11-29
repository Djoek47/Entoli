import { beforeAll, describe, expect, it } from 'vitest';
import { memoryDb, type DB } from '@/db';
import { createApp, upsertUser } from '@/lib/apps';
import { summaries } from '@/lib/app-summary';

let db: DB;
beforeAll(async () => { db = await memoryDb(); });

describe('the apps list', () => {
  it('says how far each app is and what comes next', async () => {
    const u = await upsertUser(db, { githubId: 's1', login: 'sam' });
    const { app: withRepo } = await createApp(db, u.id, { name: 'Shop', repo: 'acme/shop' });
    const { app: none } = await createApp(db, u.id, { name: 'Nothing yet' });
    const s = await summaries(db, [withRepo, none]);
    expect(s[withRepo.id]).toMatchObject({ percent: 0, next: 'Read the code', category: null });
    expect(s[none.id]).toMatchObject({ next: 'Connect a repository' });
    expect(await summaries(db, [])).toEqual({});
  });
});
