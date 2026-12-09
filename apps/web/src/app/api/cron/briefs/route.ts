// Hourly (vercel.json): fetch facts for apps whose brief hour it is, and write their briefs.
import { NextResponse, type NextRequest } from 'next/server';
import { getDb } from '@/db';
import { runScheduledBriefs } from '@/lib/briefs';

export const maxDuration = 300;
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  return NextResponse.json({ briefs: await runScheduledBriefs(await getDb()) });
}
