// GET /api/apps/:id/export — everything Entoli made for this app, as a zip.
import { NextResponse } from 'next/server';
import { getDb } from '@/db';
import { getApp } from '@/lib/apps';
import { exportAppZip } from '@/lib/project';
import { requireMember } from '@/lib/session';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireMember();
  const db = await getDb();
  const app = await getApp(db, user.id, (await params).id);
  if (!app) return NextResponse.json({ error: 'not found' }, { status: 404 });
  try {
    const zip = await exportAppZip(db, app);
    const name = app.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'app';
    return new NextResponse(Buffer.from(zip), { headers: { 'content-type': 'application/zip', 'content-disposition': `attachment; filename="${name}-entoli.zip"` } });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 409 });
  }
}
