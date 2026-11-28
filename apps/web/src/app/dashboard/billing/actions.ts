'use server';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { getDb } from '@/db';
import { requireUser } from '@/lib/session';

const q = (s: string) => encodeURIComponent(s.slice(0, 300));
async function origin() {
  const h = await headers();
  return process.env.APP_URL ?? `${h.get('x-forwarded-proto') ?? 'http'}://${h.get('host')}`;
}

export async function subscribeAction(tier: 'l1' | 'l2' = 'l1') {
  const user = await requireUser();
  const { getStripe, createAccountCheckout } = await import('@/lib/billing');
  const stripe = getStripe();
  if (!stripe) redirect(`/dashboard/billing?error=${q('Payments are not set up on this deployment yet.')}`);
  let url: string;
  try { url = await createAccountCheckout(await getDb(), stripe, { user, kind: 'subscription', tier: tier === 'l2' ? 'l2' : 'l1', origin: await origin() }); }
  catch (e) { redirect(`/dashboard/billing?error=${q((e as Error).message)}`); }
  redirect(url);
}

export async function buyPackAction() {
  const user = await requireUser();
  const { getStripe, createAccountCheckout } = await import('@/lib/billing');
  const stripe = getStripe();
  if (!stripe) redirect(`/dashboard/billing?error=${q('Payments are not set up on this deployment yet.')}`);
  let url: string;
  try { url = await createAccountCheckout(await getDb(), stripe, { user, kind: 'pack', origin: await origin() }); }
  catch (e) { redirect(`/dashboard/billing?error=${q((e as Error).message)}`); }
  redirect(url);
}

export async function accountPortalAction() {
  const user = await requireUser();
  const { getStripe, createAccountPortal } = await import('@/lib/billing');
  const stripe = getStripe();
  if (!stripe) redirect('/dashboard/billing');
  let url: string;
  try { url = await createAccountPortal(stripe, user, await origin()); }
  catch (e) { redirect(`/dashboard/billing?error=${q((e as Error).message)}`); }
  redirect(url);
}

/** Teams: we do it for you. A paid request (Stripe), then we get in touch. */
export async function teamsAction(form: FormData) {
  const user = await requireUser();
  const { getStripe, createManagedCheckout } = await import('@/lib/billing');
  const stripe = getStripe();
  if (!stripe) redirect(`/dashboard/billing?error=${q('Payments are not set up on this deployment yet.')}`);
  let url: string;
  try { url = await createManagedCheckout(await getDb(), stripe, { user, appId: null, notes: String(form.get('notes') ?? '').slice(0, 2000), origin: await origin() }); }
  catch (e) { redirect(`/dashboard/billing?error=${q((e as Error).message)}`); }
  redirect(url);
}

/** Admins only: give tokens to someone (a tester, a refund). */
export async function grantTokensAction(form: FormData) {
  const me = await requireUser();
  const { isAdmin, grant } = await import('@/lib/credits');
  if (!isAdmin(me)) redirect('/dashboard');
  const db = await getDb();
  const login = String(form.get('login') ?? '').trim();
  const amount = Math.floor(Number(form.get('amount') ?? 0));
  const { users } = await import('@/db/schema');
  const { eq } = await import('drizzle-orm');
  const [u] = await db.select().from(users).where(eq(users.login, login));
  if (!u) redirect(`/dashboard/admin?error=${q(`No account with the login "${login}". They must sign in once first.`)}`);
  if (!(amount > 0 && amount <= 1_000_000)) redirect(`/dashboard/admin?error=${q('Give between 1 and 1,000,000 tokens.')}`);
  await grant(db, u.id, amount, `Gift from ${me.login}`);
  revalidatePath('/dashboard/admin');
}

/** Admins only: turn access on or off for someone without Stripe (testers, partners). */
export async function setAccessAction(userId: string, on: boolean) {
  const me = await requireUser();
  const { isAdmin, setSubscription } = await import('@/lib/credits');
  if (!isAdmin(me)) redirect('/dashboard');
  await setSubscription(await getDb(), userId, { id: null, status: on ? 'active' : 'canceled' });
  revalidatePath('/dashboard/admin');
}
