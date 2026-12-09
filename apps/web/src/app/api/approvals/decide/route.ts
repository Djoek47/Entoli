// POST /api/approvals/decide — a parent's yes or no, from inside the app.
import { NextResponse, type NextRequest } from 'next/server';
import { getDb } from '@/db';
import { decideFromApp } from '@/lib/approvals';

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'authorization, content-type', 'access-control-max-age': '86400' };
export function OPTIONS() { return new NextResponse(null, { status: 204, headers: CORS }); }
export async function POST(req: NextRequest) {
  const a = req.headers.get('authorization') ?? '';
  const r = await decideFromApp(await getDb(), a.startsWith('Bearer ') ? a.slice(7).trim() : null, await req.json().catch(() => null));
  return NextResponse.json(r.body, { status: r.status, headers: CORS });
}
