// POST /api/briefs — the app sends its facts; Entoli writes a brief. GET ?since=<ms> — the newest brief, for a device.
import { NextResponse, type NextRequest } from 'next/server';
import { getDb } from '@/db';
import { briefFromApp, latestBrief } from '@/lib/briefs';

export const maxDuration = 60;
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'authorization, content-type', 'access-control-max-age': '86400' };
const keyOf = (req: NextRequest) => { const a = req.headers.get('authorization') ?? ''; return a.startsWith('Bearer ') ? a.slice(7).trim() : null; };
export function OPTIONS() { return new NextResponse(null, { status: 204, headers: CORS }); }
export async function POST(req: NextRequest) {
  const r = await briefFromApp(await getDb(), keyOf(req), await req.json().catch(() => null));
  return NextResponse.json(r.body, { status: r.status, headers: CORS });
}
export async function GET(req: NextRequest) {
  const r = await latestBrief(await getDb(), keyOf(req), Number(req.nextUrl.searchParams.get('since') ?? 0));
  return NextResponse.json(r.body, { status: r.status, headers: CORS });
}
