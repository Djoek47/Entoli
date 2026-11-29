/**
 * One line per app for the apps list: how far it is (the Studio's own progress), what to do next, what kind of app.
 */
import { inArray } from 'drizzle-orm';
import type { DB } from '@/db';
import { apps, interviews } from '@/db/schema';
import { progressOf } from './progress';

type AppRow = typeof apps.$inferSelect;
export type AppSummary = { percent: number; next: string | null; category: string | null };

const NEXT: Record<string, string> = {
  read: 'Read the code', interview: 'Tell Entoli about it', style: 'Pick a style',
  integrate: 'Integrate', try: 'Try it on a phone', feedback: 'Say which menus work',
};

export async function summaries(db: DB, rows: AppRow[]): Promise<Record<string, AppSummary>> {
  if (!rows.length) return {};
  const ivs = await db.select({ appId: interviews.appId, state: interviews.state }).from(interviews).where(inArray(interviews.appId, rows.map((a) => a.id)));
  const kind = new Map(ivs.map((r) => [r.appId, (r.state as { classification?: { label?: string; category?: string } } | null)?.classification]));
  const out: Record<string, AppSummary> = {};
  await Promise.all(rows.map(async (a) => {
    const p = await progressOf(db, a);
    const open = p.stages.find((s) => s.done < 1);
    const c = kind.get(a.id);
    const next = open?.id === 'read' && !a.repo && a.origin?.kind !== 'blank' ? 'Connect a repository' : open ? NEXT[open.id] ?? null : null;
    out[a.id] = { percent: p.percent, next: p.percent >= 100 ? null : next, category: c && c.category !== 'general' ? c.label ?? null : null };
  }));
  return out;
}
