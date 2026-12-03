'use server';
import { revalidatePath } from 'next/cache';
import { getDb } from '@/db';
import { getApp } from '@/lib/apps';
import { requireMember } from '@/lib/session';
import type { Turn } from '@/lib/interview';

export type InterviewView = { question: string | null; context: number; category: string; categoryId: string; turns: Turn[]; error?: string };

async function load(appId: string) {
  const user = await requireMember();
  const db = await getDb();
  const app = await getApp(db, user.id, appId);
  if (!app) throw new Error('App not found.');
  return { db, app };
}

const view = (s: { context: number; classification: { label: string; category: string }; turns: Turn[] }, question: string | null, error?: string): InterviewView =>
  ({ question, context: s.context, category: s.classification.label, categoryId: s.classification.category, turns: s.turns.slice(-8), ...(error ? { error } : {}) });

export async function startInterviewAction(appId: string, restart = false): Promise<InterviewView> {
  const { db, app } = await load(appId);
  const { startInterview } = await import('@/lib/interview-store');
  const r = await startInterview(db, app, { restart });
  revalidatePath(`/dashboard/apps/${appId}/studio`);
  return view(r.state, r.question);
}

export async function answerInterviewAction(appId: string, text: string, via: 'voice' | 'text'): Promise<InterviewView> {
  const { db, app } = await load(appId);
  const { answerInterview } = await import('@/lib/interview-store');
  const r = await answerInterview(db, app, String(text ?? ''), { via });
  return view(r.state, r.question, r.error);
}

export async function feedbackAction(appId: string, act: string, verdict: 'good' | 'fix', note?: string): Promise<void> {
  const { db, app } = await load(appId);
  const { giveFeedback } = await import('@/lib/progress');
  const { skillOf } = await import('@/lib/apps');
  const { PLAN, planToTry } = await import('@/lib/plan-try');
  const known = act === PLAN ? !!planToTry(skillOf(app)) : !!skillOf(app)?.acts.some((a) => a.name === act);
  if (!known) throw new Error('Unknown feature.');
  await giveFeedback(db, app.id, act, verdict === 'good' ? 'good' : 'fix', note);
  revalidatePath(`/dashboard/apps/${appId}/studio`);
}

/** The owner corrects what kind of app this is: the category's questions change, answers are kept. Free. */
export async function setCategoryAction(appId: string, category: string): Promise<InterviewView> {
  const { db, app } = await load(appId);
  const { setInterviewCategory } = await import('@/lib/interview-store');
  const r = await setInterviewCategory(db, app, String(category));
  revalidatePath(`/dashboard/apps/${appId}/studio`);
  return view(r.state, r.question);
}
