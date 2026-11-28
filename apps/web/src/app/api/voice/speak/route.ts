// POST /api/voice/speak { text } — a natural English voice (OpenAI text-to-speech) for members.
// 204 = use the browser's own voice (not a member, no key, or out of tokens): the caller falls back quietly.
import { NextResponse, type NextRequest } from 'next/server';
import { getDb } from '@/db';
import { hasAccess, isAdmin, OutOfTokens, spend, subscribed, tokensEnforced } from '@/lib/credits';
import { hit } from '@/lib/ratelimit';
import { optionalUser } from '@/lib/session';

export const maxDuration = 30;

export async function POST(req: NextRequest) {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return new NextResponse(null, { status: 204 });
  const user = await optionalUser().catch(() => null);
  if (!user || !(isAdmin(user) || subscribed(user) || (!tokensEnforced() && hasAccess(user)))) return new NextResponse(null, { status: 204 });
  const body = (await req.json().catch(() => ({}))) as { text?: unknown };
  const text = typeof body.text === 'string' ? body.text.trim().slice(0, 600) : '';
  if (!text) return NextResponse.json({ error: 'text required' }, { status: 400 });
  const db = await getDb();
  if (!(await hit(db, `speak:${user.id}`, 60, 60_000)).ok) return new NextResponse(null, { status: 204 });
  try { await spend(db, user.id, 'speech'); } catch (e) { if (e instanceof OutOfTokens) return new NextResponse(null, { status: 204 }); throw e; }
  const r = await fetch('https://api.openai.com/v1/audio/speech', {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: process.env.VOICE_TTS_MODEL ?? 'gpt-4o-mini-tts',
      voice: process.env.VOICE_TTS_VOICE ?? 'coral',
      input: text,
      instructions: 'Speak in natural, warm, clear English, at a relaxed pace, like a friendly product guide.',
      response_format: 'mp3',
    }),
  }).catch(() => null);
  if (!r?.ok || !r.body) return new NextResponse(null, { status: 204 });
  return new NextResponse(r.body, { headers: { 'content-type': 'audio/mpeg', 'cache-control': 'no-store' } });
}
