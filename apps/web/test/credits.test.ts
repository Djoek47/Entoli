import Stripe from 'stripe';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { memoryDb, type DB } from '@/db';
import { createApp, getApp, upsertUser } from '@/lib/apps';
import { applyEvent, createAccountCheckout, LOOKUP, resetPriceCache, type StripeLike } from '@/lib/billing';
import { COSTS, GRANTS, OutOfTokens, balance, grant, hasAccess, isAdmin, ledger, spend, spendForApp } from '@/lib/credits';
import { queueAnalysis } from '@/lib/analysis';

let db: DB;
beforeAll(async () => { db = await memoryDb(); });
afterEach(() => { delete process.env.ENTOLI_REQUIRE_TOKENS; delete process.env.ADMIN_LOGINS; resetPriceCache(); });

const person = (login = `p${Math.random().toString(36).slice(2, 8)}`) => upsertUser(db, { githubId: `c${Math.random()}`, login });
const real = new Stripe('sk_test_not_used_for_network');
const ev = (type: string, object: object) => ({ id: `evt_${Math.random()}`, type, data: { object } }) as unknown as Stripe.Event;

function fakeStripe() {
  const f = {
    prices: { list: vi.fn(async () => ({ data: Object.values(LOOKUP).map((k) => ({ id: `price_${k}`, lookup_key: k })) })) },
    customers: { create: vi.fn(async () => ({ id: `cus_${Math.random().toString(36).slice(2, 8)}` })) },
    checkout: { sessions: { create: vi.fn(async (p: { mode: string }) => ({ id: 'cs_1', url: `https://checkout.stripe.test/${p.mode}` })) } },
    billingPortal: { sessions: { create: vi.fn(async () => ({ url: 'https://billing.stripe.test/p' })) } },
    subscriptions: { retrieve: vi.fn(async () => ({ id: 'sub_9', status: 'active', customer: 'x', metadata: {}, items: { data: [{ current_period_end: 1_900_000_000, price: { lookup_key: LOOKUP.l2 } }] } })) },
    billing: { meterEvents: { create: vi.fn(async () => ({})) } },
    webhooks: real.webhooks,
  };
  return f as typeof f & StripeLike;
}

describe('tokens', () => {
  it('grants add up, spends take away, and a grant with the same reference counts once', async () => {
    const u = await person();
    expect(await balance(db, u.id)).toBe(0);
    expect(await grant(db, u.id, 100, 'test', 'ref-1')).toBe(true);
    expect(await grant(db, u.id, 100, 'test', 'ref-1')).toBe(false);
    await spend(db, u.id, 'interviewTurn');
    expect(await balance(db, u.id)).toBe(100 - COSTS.interviewTurn);
    expect((await ledger(db, u.id)).map((r) => r.delta)).toEqual([-COSTS.interviewTurn, 100]);
    await expect(grant(db, u.id, -5, 'no')).rejects.toThrow(/positive/);
  });

  it('without billing set up, spends are recorded but never refused; with it, an empty account is refused', async () => {
    const u = await person();
    await spend(db, u.id, 'sandboxStart');
    expect(await balance(db, u.id)).toBe(-COSTS.sandboxStart);
    process.env.ENTOLI_REQUIRE_TOKENS = '1';
    const v = await person();
    await expect(spend(db, v.id, 'sandboxStart')).rejects.toBeInstanceOf(OutOfTokens);
    await grant(db, v.id, COSTS.sandboxStart, 'top up');
    await spend(db, v.id, 'sandboxStart');
    expect(await balance(db, v.id)).toBe(0);
  });

  it('admins are never refused and always have access; others need a subscription once billing is on', async () => {
    process.env.ENTOLI_REQUIRE_TOKENS = '1';
    process.env.ADMIN_LOGINS = 'boss, other';
    const boss = await person('Boss');
    expect(isAdmin(boss)).toBe(true);
    await spend(db, boss.id, 'analyzeWithModel');
    expect(hasAccess(boss)).toBe(true);
    const guest = await person();
    expect(hasAccess(guest)).toBe(false);
    expect(hasAccess({ ...guest, subscriptionStatus: 'active' })).toBe(true);
  });

  it('a costly action says plainly when there are not enough tokens', async () => {
    process.env.ENTOLI_REQUIRE_TOKENS = '1';
    const u = await person();
    const { app } = await createApp(db, u.id, { name: 'Broke', repo: 'acme/x' });
    expect(await queueAnalysis(db, (await getApp(db, u.id, app.id))!)).toEqual({ error: `This needs ${COSTS.analyzeStatic} tokens and you have 0. Top up in Billing.` });
    await grant(db, u.id, 1000, 'top up');
    expect(await queueAnalysis(db, (await getApp(db, u.id, app.id))!)).toHaveProperty('id');
    expect(await balance(db, u.id)).toBe(1000 - COSTS.analyzeStatic);
    await spendForApp(db, app.id, 'sandboxStart');
    expect((await ledger(db, u.id))[0]).toMatchObject({ appId: app.id, delta: -COSTS.sandboxStart });
    // A free action records nothing.
    const before = (await ledger(db, u.id)).length;
    await spendForApp(db, app.id, 'proposal');
    expect((await ledger(db, u.id)).length).toBe(before);
  });
});

describe('paying with Stripe', () => {
  it('subscribe: checkout for the account, then the subscription opens every app and each paid invoice grants the month\'s tokens once', async () => {
    const s = fakeStripe();
    const u = await person();
    const { app } = await createApp(db, u.id, { name: 'Before' });
    const url = await createAccountCheckout(db, s, { user: u, kind: 'subscription', origin: 'https://entoli.dev' });
    expect(url).toBe('https://checkout.stripe.test/subscription');
    const sent = s.checkout.sessions.create.mock.calls[0]![0] as unknown as { metadata: Record<string, string>; line_items: { price: string }[] };
    expect(sent.metadata).toMatchObject({ userId: u.id, scope: 'account', kind: 'subscription' });
    expect(sent.line_items[0]!.price).toBe(`price_${LOOKUP.l2}`);
    const customer = (await (await import('@/lib/apps')).upsertUser(db, { githubId: 'x', login: 'x' }), (await db.query.users.findFirst({ where: (t, { eq }) => eq(t.id, u.id) }))!.stripeCustomerId!);

    expect(await applyEvent(db, s, ev('checkout.session.completed', { id: 'cs_1', mode: 'subscription', subscription: 'sub_9', metadata: { scope: 'account', userId: u.id, kind: 'subscription' } }))).toBe('account active');
    expect((await getApp(db, u.id, app.id))!.plan).toBe('l2');
    const after = await createApp(db, u.id, { name: 'After' });
    expect(after.app.plan).toBe('l2');

    const invoice = { id: 'in_1', customer, billing_reason: 'subscription_create', parent: { subscription_details: { subscription: 'sub_9' } } };
    expect(await applyEvent(db, s, ev('invoice.paid', invoice))).toBe(`tokens +${GRANTS.subscription}`);
    expect(await applyEvent(db, s, ev('invoice.paid', invoice))).toBe('tokens already granted');
    expect(await applyEvent(db, s, ev('invoice.paid', { ...invoice, id: 'in_2', billing_reason: 'subscription_cycle' }))).toBe(`tokens +${GRANTS.subscription}`);
    expect(await balance(db, u.id)).toBe(2 * GRANTS.subscription);

    // Cancelling closes the paid features; the tokens stay.
    expect(await applyEvent(db, s, ev('customer.subscription.deleted', { id: 'sub_9', status: 'canceled', customer, metadata: { scope: 'account', userId: u.id }, items: { data: [] } }))).toBe('account canceled');
    expect((await getApp(db, u.id, app.id))!.plan).toBe('developer');
    expect(await balance(db, u.id)).toBe(2 * GRANTS.subscription);
  });

  it('one price for both layers: the $299 subscription, one grant, every subscriber may build Layer 1 and Layer 2 apps', async () => {
    const s = fakeStripe();
    const u = await person();
    await createAccountCheckout(db, s, { user: u, kind: 'subscription', origin: 'https://entoli.dev' });
    const sent = s.checkout.sessions.create.mock.calls[0]![0] as unknown as { metadata: Record<string, string>; line_items: { price: string }[] };
    expect(sent.line_items[0]!.price).toBe(`price_${LOOKUP.l2}`);
    expect(sent.metadata.tier).toBeUndefined();
    const customer = (await db.query.users.findFirst({ where: (t, { eq }) => eq(t.id, u.id) }))!.stripeCustomerId!;
    await applyEvent(db, s, ev('checkout.session.completed', { id: 'cs_2', mode: 'subscription', subscription: 'sub_9', metadata: { scope: 'account', userId: u.id, kind: 'subscription' } }));
    const { GRANTS: G, layer2Allowed, PRICE_USD, TOKENS_PER_PERIOD } = await import('@/lib/credits');
    expect([PRICE_USD, TOKENS_PER_PERIOD]).toEqual([299, 120_000]);
    expect(await applyEvent(db, s, ev('invoice.paid', { id: 'in_one', customer, billing_reason: 'subscription_create', parent: { subscription_details: { subscription: 'sub_9' } } }))).toBe(`tokens +${G.subscription}`);
    const fresh = (await db.query.users.findFirst({ where: (t, { eq }) => eq(t.id, u.id) }))!;
    process.env.ENTOLI_REQUIRE_TOKENS = '1';
    try {
      expect(layer2Allowed(fresh)).toBe(true);
      expect(layer2Allowed({ ...fresh, subscriptionStatus: null })).toBe(false);
      const { app: deep } = await createApp(db, u.id, { name: 'Deep', level: 'L2' });
      const { app: menus } = await createApp(db, u.id, { name: 'Menus', level: 'L1' });
      expect(deep).toMatchObject({ plan: 'l2', level: 'L2' });
      expect(menus).toMatchObject({ plan: 'l2', level: 'L1' });
    } finally { delete process.env.ENTOLI_REQUIRE_TOKENS; }
  });

  it('a pack adds tokens once it is paid, and only once', async () => {
    const s = fakeStripe();
    const u = await person();
    const session = { id: 'cs_pack', mode: 'payment', payment_status: 'unpaid', metadata: { scope: 'account', userId: u.id, kind: 'pack' } };
    expect(await applyEvent(db, s, ev('checkout.session.completed', session))).toBe('pack not paid yet');
    expect(await applyEvent(db, s, ev('checkout.session.completed', { ...session, payment_status: 'paid' }))).toBe(`pack +${GRANTS.pack}`);
    expect(await applyEvent(db, s, ev('checkout.session.completed', { ...session, payment_status: 'paid' }))).toBe('pack already granted');
    expect(await balance(db, u.id)).toBe(GRANTS.pack);
  });
});

describe('the economics', () => {
  it('prices every action from its cost × the margin, at the value of a token, and never sells below cost', async () => {
    const { COSTS, COST_ASSUMPTIONS_USD, TOKEN_VALUE_USD, MARGIN } = await import('@/lib/credits');
    expect(TOKEN_VALUE_USD).toBeCloseTo(299 / 120_000, 8);
    for (const [k, tokens] of Object.entries(COSTS)) {
      const cost = COST_ASSUMPTIONS_USD[k]!;
      if (cost === 0) { expect(tokens).toBe(0); continue; }
      expect(tokens * TOKEN_VALUE_USD, k).toBeGreaterThanOrEqual(cost * MARGIN - 1e-9);
      expect(tokens * TOKEN_VALUE_USD, k).toBeLessThan(cost * MARGIN + TOKEN_VALUE_USD + 1e-9);
    }
    // A month's tokens buy a sensible amount of work.
    expect(Math.floor(120_000 / COSTS.interviewTurn)).toBeGreaterThan(5000);
    expect(Math.floor(120_000 / COSTS.liveVoiceMinute)).toBeGreaterThan(2000);
  });
});
