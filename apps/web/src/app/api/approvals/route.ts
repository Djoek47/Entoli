// POST /api/approvals — the app sends a request that needs someone's yes. GET — the app picks up decided ones.
import { NextResponse, type NextRequest } from 'next/server';
import { getDb } from '@/db';
import { createApproval, decidedApprovals, pendingForRole } from '@/lib/approvals';

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'authorization, content-type', 'access-control-max-age': '86400' };
const keyOf = (req: NextRequest) => { const a = req.headers.get('authorization') ?? ''; return a.startsWith('Bearer ') ? a.slice(7).trim() : null; };

export function OPTIONS() { return new NextResponse(null, { status: 204, headers: CORS }); }

export async function POST(req: NextRequest) {
  const r = await createApproval(await getDb(), keyOf(req), await req.json().catch(() => null));
  return NextResponse.json(r.body, { status: r.status, headers: CORS });
}

export async function GET(req: NextRequest) {
  // ?pending=<role>: what waits for this role (a parent's device). Otherwise: decisions to pick up.
  const role = req.nextUrl.searchParams.get('pending');
  const r = role ? await pendingForRole(await getDb(), keyOf(req), role.slice(0, 40)) : await decidedApprovals(await getDb(), keyOf(req));
  return NextResponse.json(r.body, { status: r.status, headers: CORS });
}
