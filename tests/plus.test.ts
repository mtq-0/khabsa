import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createDb, migrate, type Db } from '../src/server/db/db.ts';
import { MyFatoorahClient, type FetchLike } from '../src/server/plus/myfatoorah.ts';
import { PlusService } from '../src/server/plus/plus.ts';
import { PLUS_PLANS, periodEnd } from '../src/shared/plus.ts';

/**
 * A fake MyFatoorah that behaves like the real API for the calls we use (ExecutePayment, GetPaymentStatus,
 * GetRecurringPayment, CancelRecurringPayment, InitiatePayment). Tests move invoices to Paid / Canceled themselves.
 */
class FakeMyFatoorah {
  recurringEnabled = true;
  invoices = new Map<number, { value: number; ref: string; status: 'Pending' | 'Paid' | 'Canceled'; recurringId: string | null; paymentId: string }>();
  recurrings = new Map<string, { status: string; invoices: number[]; ref: string; value: number }>();
  calls: string[] = [];
  private next = 1000;
  fetch: FetchLike = async (url, init) => {
    const u = new URL(url);
    const path = u.pathname;
    this.calls.push(path);
    if (init.headers.Authorization !== 'Bearer test-key') return this.res({ IsSuccess: false, Message: 'Unauthorized', Data: null }, 401);
    const body = init.body ? JSON.parse(init.body) : {};
    if (path === '/v2/InitiatePayment') return this.ok({ PaymentMethods: [{ PaymentMethodId: 2, PaymentMethodEn: 'VISA/MASTER', CurrencyIso: body.CurrencyIso }] });
    if (path === '/v2/ExecutePayment') {
      if (body.RecurringModel && !this.recurringEnabled) return this.res({ IsSuccess: false, Message: 'Bad Request', ValidationErrors: [{ Name: 'RecurringModel', Error: 'Recurring is not enabled for your account!' }], Data: null }, 400);
      const id = this.next++;
      const recurringId = body.RecurringModel ? `RECUR${id}` : null;
      this.invoices.set(id, { value: body.InvoiceValue, ref: body.CustomerReference, status: 'Pending', recurringId, paymentId: `PAY${id}` });
      if (recurringId) this.recurrings.set(recurringId, { status: 'Draft', invoices: [id], ref: body.CustomerReference, value: body.InvoiceValue });
      return this.ok({ InvoiceId: id, PaymentURL: `https://demo.myfatoorah.com/pay/${id}`, RecurringId: recurringId });
    }
    if (path === '/v2/GetPaymentStatus') {
      const inv = body.KeyType === 'InvoiceId' ? this.invoices.get(Number(body.Key)) : [...this.invoices.values()].find((i) => i.paymentId === body.Key);
      const id = [...this.invoices.entries()].find(([, v]) => v === inv)?.[0];
      if (!inv || id == null) return this.res({ IsSuccess: false, Message: 'Not found', Data: null }, 404);
      return this.ok({ InvoiceId: id, InvoiceStatus: inv.status, CustomerReference: inv.ref, UserDefinedField: null, InvoiceValue: inv.value, InvoiceTransactions: [] });
    }
    if (path === '/v2/GetRecurringPayment')
      return this.ok({
        RecurringPayment: [...this.recurrings.entries()].map(([rid, r]) => ({
          RecurringId: rid,
          RecurringStatus: r.status,
          IsActive: r.status === 'Active',
          RecurringInvoices: r.invoices.map((i) => ({ InvoiceId: i, CustomerReference: r.ref, InvoiceStatus: this.invoices.get(i)!.status })),
        })),
      });
    if (path === '/v2/CancelRecurringPayment') {
      const r = this.recurrings.get(u.searchParams.get('recurringId') ?? '');
      if (!r) return this.res({ IsSuccess: false, Message: 'Not found', Data: null }, 404);
      r.status = 'Canceled';
      return this.ok(true);
    }
    return this.res({ IsSuccess: false, Message: 'unknown', Data: null }, 404);
  };
  private ok(data: unknown) {
    return this.res({ IsSuccess: true, Message: '', ValidationErrors: null, Data: data }, 200);
  }
  private res(body: unknown, status: number) {
    return Promise.resolve({ ok: status < 400, status, json: async () => body });
  }
  pay(invoiceId: number) {
    this.invoices.get(invoiceId)!.status = 'Paid';
    const inv = this.invoices.get(invoiceId)!;
    if (inv.recurringId) this.recurrings.get(inv.recurringId)!.status = 'Active';
    return inv.paymentId;
  }
  /** MyFatoorah charges the next period: a new invoice that carries the first payment's reference */
  renew(recurringId: string, status: 'Paid' | 'Canceled' = 'Paid') {
    const r = this.recurrings.get(recurringId)!;
    const id = this.next++;
    this.invoices.set(id, { value: r.value, ref: r.ref, status, recurringId, paymentId: `PAY${id}` });
    r.invoices.push(id);
    return id;
  }
  lastInvoice() {
    return Math.max(...this.invoices.keys());
  }
}

let db: Db;
let mf: FakeMyFatoorah;
let clock: Date;
let plus: PlusService;
const user = { id: '', name: 'أبو سند', email: 'a@khabsa.test' };
const make = (opts: { sales?: boolean; client?: boolean } = {}) =>
  new PlusService(
    db,
    {
      client: opts.client === false ? null : new MyFatoorahClient({ apiKey: 'test-key', apiBase: 'https://apitest.myfatoorah.com' }, mf.fetch),
      salesEnabled: opts.sales ?? true,
      currency: 'JOD',
      paymentMethodId: 2,
      publicUrl: 'https://khabsa.test',
      retryCount: 3,
    },
    () => clock,
  );
const paymentIdOf = (invoiceId: number) => mf.invoices.get(invoiceId)!.paymentId;

beforeAll(async () => {
  db = await createDb(process.env.KHABSA_TEST_DB ?? 'pglite:memory');
  await migrate(db);
});
afterAll(async () => db.close());
beforeEach(async () => {
  await db.query('delete from plus_payments');
  await db.query('delete from plus_subscriptions');
  await db.query('delete from plus_state');
  await db.query('delete from users');
  user.id = (await db.query<{ id: string }>(`insert into users (username, display_name, is_guest, email, password_hash) values ('abosanad', 'أبو سند', false, 'a@khabsa.test', 'x') returning id`)).rows[0].id;
  mf = new FakeMyFatoorah();
  clock = new Date();
  plus = make();
  await plus.init();
});

describe('KHABSA PLUS over MyFatoorah', () => {
  it('weekly 1.49 and monthly 4.99; periods of 7 days and one calendar month', () => {
    expect(PLUS_PLANS.weekly.price).toBe(1.49);
    expect(PLUS_PLANS.monthly.price).toBe(4.99);
    expect(periodEnd('weekly', new Date('2027-01-01T10:00:00Z')).toISOString()).toBe('2027-01-08T10:00:00.000Z');
    expect(periodEnd('monthly', new Date('2027-01-15T10:00:00Z')).toISOString()).toBe('2027-02-15T10:00:00.000Z');
  });

  it('nothing can be bought when MyFatoorah is not configured or sales are off', async () => {
    const off = make({ sales: false });
    expect((await off.state(user.id)).available).toBe(false);
    await expect(off.checkout(user, 'weekly')).rejects.toThrow();
    const none = make({ client: false });
    await expect(none.checkout(user, 'weekly')).rejects.toThrow();
    expect(mf.calls).toEqual([]);
  });

  it('checkout creates a recurring invoice with the real price; only the MyFatoorah-confirmed payment activates PLUS', async () => {
    const r = await plus.checkout(user, 'monthly');
    expect(r.autoRenew).toBe(true);
    expect(r.url).toMatch(/^https:\/\/demo\.myfatoorah\.com\/pay\//);
    const inv = mf.lastInvoice();
    expect(mf.invoices.get(inv)!.value).toBe(4.99);
    expect(plus.isPlus(user.id)).toBe(false);
    // the browser comes back before paying: still pending, no PLUS
    expect(await plus.confirmByPaymentId(paymentIdOf(inv))).toBe('pending');
    expect(plus.isPlus(user.id)).toBe(false);
    // a forged or unknown payment id changes nothing
    expect(await plus.confirmByPaymentId('PAY-FORGED')).toBe('unknown');
    mf.pay(inv);
    expect(await plus.confirmByPaymentId(paymentIdOf(inv))).toBe('paid');
    expect(plus.isPlus(user.id)).toBe(true);
    const st = await plus.state(user.id);
    expect(st.active).toBe(true);
    expect(st.subscription).toMatchObject({ plan: 'monthly', status: 'active', autoRenew: true });
    expect(new Date(st.subscription!.periodEnd!).getTime()).toBe(periodEnd('monthly', clock).getTime());
    expect(st.payments).toEqual([expect.objectContaining({ kind: 'initial', amount: 4.99, currency: 'JOD', status: 'paid' })]);
    // the same payment confirmed again (callback refresh + webhook) is counted once
    expect(await plus.confirmByPaymentId(paymentIdOf(inv))).toBe('paid');
    expect((await plus.state(user.id)).payments).toHaveLength(1);
    // a second checkout while auto-renewing is refused
    await expect(plus.checkout(user, 'weekly')).rejects.toThrow();
  });

  it('the same payment confirmed at the same moment (redirect + webhook + reconcile) extends the period exactly once', async () => {
    await plus.checkout(user, 'weekly');
    const inv = mf.lastInvoice();
    mf.pay(inv);
    const results = await Promise.all([1, 2, 3, 4].map(() => plus.confirmByPaymentId(paymentIdOf(inv))));
    expect(results).toEqual(['paid', 'paid', 'paid', 'paid']);
    const st = await plus.state(user.id);
    expect(new Date(st.subscription!.periodEnd!).getTime()).toBe(periodEnd('weekly', clock).getTime());
    expect(st.payments.filter((p) => p.status === 'paid')).toHaveLength(1);
  });

  it('when the account has no Recurring, the checkout falls back to one paid period (no auto-renewal) and remembers it', async () => {
    mf.recurringEnabled = false;
    const r = await plus.checkout(user, 'weekly');
    expect(r.autoRenew).toBe(false);
    expect((await plus.state(user.id)).autoRenewSupported).toBe(false);
    mf.pay(mf.lastInvoice());
    await plus.confirmByInvoiceId(String(mf.lastInvoice()));
    expect((await plus.state(user.id)).subscription).toMatchObject({ status: 'active', autoRenew: false });
    // after the period ends, PLUS ends
    clock = new Date(clock.getTime() + 8 * 86_400_000);
    expect(plus.isPlus(user.id)).toBe(false);
  });

  it('renewals: a paid renewal invoice extends the period once; a failed recurring ends PLUS at the period end', async () => {
    await plus.checkout(user, 'weekly');
    const first = mf.lastInvoice();
    mf.pay(first);
    await plus.confirmByInvoiceId(String(first));
    const rid = mf.invoices.get(first)!.recurringId!;
    const end1 = new Date((await plus.state(user.id)).subscription!.periodEnd!).getTime();
    // MyFatoorah charges the next week; the webhook only says "something changed"
    const renewal = mf.renew(rid);
    await plus.webhook({ Event: { Code: 5 }, Data: { Recurring: { Id: rid }, Payment: { Invoice: { Id: String(renewal) } } } });
    const s = await plus.state(user.id);
    expect(new Date(s.subscription!.periodEnd!).getTime()).toBe(end1 + 7 * 86_400_000);
    expect(s.payments.map((p) => p.kind).sort()).toEqual(['initial', 'renewal']);
    await plus.webhook({ Data: { Invoice: { Id: String(renewal) } } });
    expect((await plus.state(user.id)).payments).toHaveLength(2);
    // a missed webhook is caught by the reconciler near the end of the period
    clock = new Date(end1 + 7 * 86_400_000 - 3_600_000);
    const renewal2 = mf.renew(rid);
    expect(renewal2).toBeGreaterThan(renewal);
    await db.query(`update plus_subscriptions set period_end = now() + interval '1 hour'`);
    const rec = await plus.reconcile();
    expect(rec.renewed).toBe(1);
    // the card fails all retries: MyFatoorah marks the recurring Uncompleted
    mf.recurrings.get(rid)!.status = 'Uncompleted';
    await db.query(`update plus_subscriptions set period_end = now() + interval '1 hour'`);
    await plus.reconcile();
    expect((await plus.state(user.id)).subscription!.status).toBe('payment_failed');
    await db.query(`update plus_subscriptions set period_end = now() - interval '1 minute'`);
    await plus.expireDue();
    await plus.init();
    expect(plus.isPlus(user.id)).toBe(false);
    expect((await plus.state(user.id)).subscription!.status).toBe('expired');
  });

  it('a webhook cannot grant PLUS by itself: the invoice is re-checked with MyFatoorah', async () => {
    await plus.checkout(user, 'weekly');
    await plus.webhook({ Event: { Code: 1 }, Data: { Invoice: { Id: String(mf.lastInvoice()), Status: 'PAID' }, Transaction: { Status: 'SUCCESS' } } });
    expect(plus.isPlus(user.id)).toBe(false);
    await plus.webhook({ Data: { Invoice: { Id: '99999999' } } });
    await plus.webhook({ Data: { Invoice: { Id: "1; drop table users" } } });
    await plus.webhook(null);
    expect(plus.isPlus(user.id)).toBe(false);
  });

  it('a failed first payment leaves no PLUS; cancel stops renewals at MyFatoorah and keeps PLUS until the period end', async () => {
    await plus.checkout(user, 'weekly');
    mf.invoices.get(mf.lastInvoice())!.status = 'Canceled';
    expect(await plus.confirmByInvoiceId(String(mf.lastInvoice()))).toBe('failed');
    expect(plus.isPlus(user.id)).toBe(false);
    await expect(plus.cancel(user.id)).rejects.toThrow();

    await plus.checkout(user, 'monthly');
    const inv = mf.lastInvoice();
    mf.pay(inv);
    await plus.confirmByInvoiceId(String(inv));
    const rid = mf.invoices.get(inv)!.recurringId!;
    await plus.cancel(user.id);
    expect(mf.recurrings.get(rid)!.status).toBe('Canceled');
    const s = await plus.state(user.id);
    expect(s.subscription).toMatchObject({ status: 'canceled', autoRenew: false });
    expect(s.active).toBe(true);
    expect(s.payments.map((p) => p.status)).toEqual(['paid', 'failed']);
    clock = new Date(clock.getTime() + 32 * 86_400_000);
    expect(plus.isPlus(user.id)).toBe(false);
  });

  it('admin diagnostics: the key works, the methods, and asking MyFatoorah whether Recurring is enabled', async () => {
    const d = await plus.diagnose();
    expect(d).toMatchObject({ configured: true, keyWorks: true, methods: [{ id: 2, currency: 'JOD' }] });
    expect(await plus.checkRecurring()).toBe(true);
    mf.recurringEnabled = false;
    expect(await plus.checkRecurring()).toBe(false);
    expect((await plus.state(null)).autoRenewSupported).toBe(false);
    const bad = new PlusService(db, { client: new MyFatoorahClient({ apiKey: 'wrong', apiBase: 'https://apitest.myfatoorah.com' }, mf.fetch), salesEnabled: true, currency: 'JOD', paymentMethodId: 2, publicUrl: 'https://khabsa.test', retryCount: 3 });
    expect((await bad.diagnose()).keyWorks).toBe(false);
  });
});
