/**
 * KHABSA PLUS subscriptions over MyFatoorah.
 *
 * Trust model: nothing the browser or a webhook says is believed. Every payment is confirmed server-to-server with
 * GetPaymentStatus for an invoice that WE created (its id is stored with the payment row before the player is redirected),
 * so neither the amount nor the owner can be forged. Webhooks only trigger that same check.
 *
 * Auto-renewal uses MyFatoorah Recurring (RecurringModel on ExecutePayment). MyFatoorah only allows it when it is enabled on
 * the merchant account; when the API answers "Recurring is not enabled for your account", the checkout is created as a
 * one-period payment instead (autoRenew = false) and that answer is remembered (`plus_state.recurring`).
 */
import { AppError } from '../../shared/errors.ts';
import { PLUS_PLANS, periodEnd, type PlusPaymentView, type PlusPlanId, type PlusState, type PlusStatus, type PlusSubscriptionView } from '../../shared/plus.ts';
import type { Db, Queryable } from '../db/db.ts';
import { MyFatoorahError, type MyFatoorahClient, type PaymentStatusResult } from './myfatoorah.ts';

export interface PlusConfig {
  /** null: MyFatoorah is not configured on this server */
  client: MyFatoorahClient | null;
  /** sales switched on (PLUS_SALES_ENABLED=true); with it off nothing can be bought, existing subscriptions keep working */
  salesEnabled: boolean;
  currency: string;
  /** the payment method used for checkout; it must support Recurring on the account (2 = VISA/MASTER on MyFatoorah) */
  paymentMethodId: number;
  /** https://… public URL of this server (for the MyFatoorah callback) */
  publicUrl: string;
  /** failed renewals are retried by MyFatoorah this many times (0..5) before the recurring stops */
  retryCount: number;
}

interface SubRow {
  id: string;
  user_id: string;
  plan: PlusPlanId;
  status: PlusStatus;
  auto_renew: boolean;
  recurring_id: string | null;
  period_end: Date | null;
  canceled_at: Date | null;
  created_at: Date;
}
interface PayRow {
  id: string;
  subscription_id: string;
  user_id: string;
  kind: 'initial' | 'renewal';
  invoice_id: string | null;
  amount: string;
  currency: string;
  status: 'pending' | 'paid' | 'failed' | 'canceled';
  created_at: Date;
  paid_at: Date | null;
}

const iso = (d: Date | null) => (d ? new Date(d).toISOString() : null);

export class PlusService {
  /** userId -> end of the paid period (ms); only players with access right now. Read synchronously by the rooms. */
  private access = new Map<string, number>();
  private recurring: boolean | null = null;

  private readonly db: Db;
  private readonly cfg: PlusConfig;
  private readonly now: () => Date;
  constructor(db: Db, cfg: PlusConfig, now: () => Date = () => new Date()) {
    this.db = db;
    this.cfg = cfg;
    this.now = now;
  }

  get available(): boolean {
    return !!this.cfg.client && this.cfg.salesEnabled;
  }

  /** load who has PLUS right now and what we know about the account (call once at startup) */
  async init(): Promise<void> {
    const rows = await this.db.query<{ user_id: string; period_end: Date }>(
      `select user_id, max(period_end) as period_end from plus_subscriptions where status in ('active', 'canceled', 'payment_failed') and period_end > now() group by user_id`,
    );
    this.access = new Map(rows.rows.map((r) => [r.user_id, new Date(r.period_end).getTime()]));
    const s = await this.db.query<{ value: { enabled: boolean } }>(`select value from plus_state where key = 'recurring'`);
    this.recurring = s.rows[0] ? !!s.rows[0].value.enabled : null;
  }

  /** synchronous: does this player have PLUS right now? (room hosts: their PLUS unlocks PLUS games for the whole room) */
  isPlus(userId: string | null | undefined): boolean {
    if (!userId) return false;
    const end = this.access.get(userId);
    if (!end) return false;
    if (end > this.now().getTime()) return true;
    this.access.delete(userId);
    return false;
  }

  private async setRecurring(enabled: boolean) {
    this.recurring = enabled;
    await this.db.query(
      `insert into plus_state (key, value) values ('recurring', $1::jsonb) on conflict (key) do update set value = excluded.value, updated_at = now()`,
      [JSON.stringify({ enabled })],
    );
  }

  private async refreshAccess(userId: string, q: Queryable = this.db) {
    const r = await q.query<{ period_end: Date | null }>(
      `select max(period_end) as period_end from plus_subscriptions where user_id = $1 and status in ('active', 'canceled', 'payment_failed')`,
      [userId],
    );
    const end = r.rows[0]?.period_end ? new Date(r.rows[0].period_end).getTime() : 0;
    if (end > this.now().getTime()) this.access.set(userId, end);
    else this.access.delete(userId);
  }

  // -------------------------------------------------------------------------------------------- state for the player
  async state(userId: string | null): Promise<PlusState> {
    const base = {
      available: this.available,
      currency: this.cfg.currency,
      plans: Object.values(PLUS_PLANS),
      autoRenewSupported: this.recurring,
    };
    if (!userId) return { ...base, active: false, subscription: null, payments: [] };
    await this.expireDue();
    const sub = (
      await this.db.query<SubRow>(
        `select * from plus_subscriptions where user_id = $1 and status <> 'pending' order by (status = 'active') desc, coalesce(period_end, created_at) desc limit 1`,
        [userId],
      )
    ).rows[0];
    const pays = await this.db.query<PayRow>(`select * from plus_payments where user_id = $1 and status <> 'pending' order by created_at desc limit 24`, [userId]);
    return {
      ...base,
      active: this.isPlus(userId),
      subscription: sub ? this.subView(sub) : null,
      payments: pays.rows.map((p): PlusPaymentView => ({ id: p.id, kind: p.kind, amount: Number(p.amount), currency: p.currency, status: p.status, createdAt: iso(p.created_at)!, paidAt: iso(p.paid_at) })),
    };
  }

  private subView(s: SubRow): PlusSubscriptionView {
    return { id: s.id, plan: s.plan, status: s.status, autoRenew: s.auto_renew, periodEnd: iso(s.period_end), createdAt: iso(s.created_at)!, canceledAt: iso(s.canceled_at) };
  }

  // -------------------------------------------------------------------------------------------- checkout
  /** create the MyFatoorah invoice and return the page the player pays on */
  async checkout(user: { id: string; name: string; email: string | null }, plan: PlusPlanId): Promise<{ url: string; autoRenew: boolean }> {
    const client = this.cfg.client;
    if (!client || !this.cfg.salesEnabled) throw new AppError('FORBIDDEN', 'الاشتراك مش متاح حالياً.');
    const live = await this.db.query<SubRow>(`select * from plus_subscriptions where user_id = $1 and status = 'active' and period_end > now()`, [user.id]);
    if (live.rows.some((s) => s.auto_renew)) throw new AppError('CONFLICT', 'اشتراكك فعّال وبيتجدد لحاله.');
    const p = PLUS_PLANS[plan];
    const sub = (await this.db.query<{ id: string }>(`insert into plus_subscriptions (user_id, plan) values ($1, $2) returning id`, [user.id, plan])).rows[0];
    const pay = (
      await this.db.query<{ id: string }>(`insert into plus_payments (subscription_id, user_id, kind, amount, currency) values ($1, $2, 'initial', $3, $4) returning id`, [sub.id, user.id, p.price, this.cfg.currency])
    ).rows[0];
    const callback = `${this.cfg.publicUrl}/api/plus/callback`;
    const req = {
      PaymentMethodId: this.cfg.paymentMethodId,
      InvoiceValue: p.price,
      DisplayCurrencyIso: this.cfg.currency,
      CustomerName: user.name.slice(0, 50) || 'KHABSA',
      ...(user.email ? { CustomerEmail: user.email } : {}),
      CallBackUrl: callback,
      ErrorUrl: callback,
      CustomerReference: pay.id,
      UserDefinedField: `plus:${plan}`,
      Language: 'ar' as const,
      InvoiceItems: [{ ItemName: `KHABSA PLUS ${p.name}`, Quantity: 1, UnitPrice: p.price }],
    };
    let autoRenew = this.recurring !== false;
    let res;
    try {
      res = await client.executePayment(autoRenew ? { ...req, RecurringModel: { RecurringType: p.recurringType, Iteration: 0, RetryCount: this.cfg.retryCount } } : req);
      if (autoRenew && this.recurring !== true) await this.setRecurring(true);
    } catch (e) {
      if (!(e instanceof MyFatoorahError) || !autoRenew || !e.recurringDisabled) {
        await this.db.query(`update plus_payments set status = 'failed' where id = $1`, [pay.id]);
        console.error('[plus] checkout failed', e instanceof Error ? e.message : e);
        throw new AppError('SERVER_ERROR', 'ما قدرنا نفتح صفحة الدفع. جرّب كمان شوي.');
      }
      // the account has no Recurring: one paid period, renewed by hand
      await this.setRecurring(false);
      autoRenew = false;
      res = await client.executePayment(req);
    }
    await this.db.query(`update plus_payments set invoice_id = $2 where id = $1`, [pay.id, String(res.InvoiceId)]);
    await this.db.query(`update plus_subscriptions set auto_renew = $2, recurring_id = $3, updated_at = now() where id = $1`, [sub.id, autoRenew && !!res.RecurringId, res.RecurringId ?? null]);
    return { url: res.PaymentURL, autoRenew: autoRenew && !!res.RecurringId };
  }

  // -------------------------------------------------------------------------------------------- verification
  /** the browser comes back from MyFatoorah with ?paymentId=…: confirm it with MyFatoorah itself */
  async confirmByPaymentId(paymentId: string): Promise<'paid' | 'pending' | 'failed' | 'unknown'> {
    const client = this.cfg.client;
    if (!client) return 'unknown';
    let st: PaymentStatusResult;
    try {
      st = await client.getPaymentStatus(paymentId, 'PaymentId');
    } catch (e) {
      console.error('[plus] status check failed', e instanceof Error ? e.message : e);
      return 'unknown';
    }
    return this.apply(st, paymentId);
  }

  /** a webhook or the reconciler saw an invoice: confirm it with MyFatoorah itself */
  async confirmByInvoiceId(invoiceId: string): Promise<'paid' | 'pending' | 'failed' | 'unknown'> {
    const client = this.cfg.client;
    if (!client) return 'unknown';
    try {
      return await this.apply(await client.getPaymentStatus(invoiceId, 'InvoiceId'));
    } catch (e) {
      console.error('[plus] status check failed', e instanceof Error ? e.message : e);
      return 'unknown';
    }
  }

  /**
   * Apply a status that came from MyFatoorah. The invoice must be one we know:
   * - our first-payment invoice (invoice_id stored at checkout), or
   * - a renewal of one of our recurring subscriptions (its CustomerReference is our first payment's id, MyFatoorah copies it).
   */
  private async apply(st: PaymentStatusResult, paymentId?: string): Promise<'paid' | 'pending' | 'failed' | 'unknown'> {
    const invoiceId = String(st.InvoiceId);
    const paid = st.InvoiceStatus === 'Paid';
    const failed = st.InvoiceStatus === 'Canceled' || (!paid && (st.InvoiceTransactions ?? []).some((t) => /fail|cancel/i.test(t.TransactionStatus)) && !(st.InvoiceTransactions ?? []).some((t) => /succ/i.test(t.TransactionStatus)));
    return this.db.transaction(async (tx) => {
      let pay = (await tx.query<PayRow>(`select * from plus_payments where invoice_id = $1`, [invoiceId])).rows[0];
      if (!pay) {
        // a renewal invoice: link it through the first payment's reference
        const first = st.CustomerReference ? (await tx.query<PayRow>(`select * from plus_payments where id::text = $1 and kind = 'initial'`, [st.CustomerReference])).rows[0] : undefined;
        if (!first) return 'unknown';
        const sub = (await tx.query<SubRow>(`select * from plus_subscriptions where id = $1`, [first.subscription_id])).rows[0];
        if (!sub?.recurring_id) return 'unknown';
        pay = (
          await tx.query<PayRow>(
            `insert into plus_payments (subscription_id, user_id, kind, invoice_id, amount, currency) values ($1, $2, 'renewal', $3, $4, $5)
             on conflict (invoice_id) do update set invoice_id = excluded.invoice_id returning *`,
            [sub.id, sub.user_id, invoiceId, first.amount, first.currency],
          )
        ).rows[0];
      }
      if (pay.status === 'paid') return 'paid'; // already counted: idempotent
      if (!paid) {
        if (failed) await tx.query(`update plus_payments set status = 'failed', payment_id = coalesce($2, payment_id) where id = $1`, [pay.id, paymentId ?? null]);
        if (failed && pay.kind === 'initial') await tx.query(`update plus_subscriptions set status = 'expired', updated_at = now() where id = $1 and status = 'pending'`, [pay.subscription_id]);
        return failed ? 'failed' : 'pending';
      }
      const now = this.now();
      // claim the payment: only one caller (webhook, redirect check, reconcile) can move it to paid.
      // Compare-and-set instead of a row lock, so it is just as safe on Cloudflare D1 (no interactive transactions).
      const claimed = await tx.query(`update plus_payments set status = 'paid', paid_at = $2, payment_id = coalesce($3, payment_id) where id = $1 and status <> 'paid' returning id`, [
        pay.id,
        now,
        paymentId ?? null,
      ]);
      if (!claimed.rowCount) return 'paid';
      // extend the period; retried if another renewal of the same subscription moved period_end in between
      for (let attempt = 0; ; attempt++) {
        const sub = (await tx.query<SubRow>(`select * from plus_subscriptions where id = $1 for update`, [pay.subscription_id])).rows[0];
        const from = sub.period_end && new Date(sub.period_end) > now ? new Date(sub.period_end) : now;
        const end = periodEnd(sub.plan, from);
        const status: PlusStatus = sub.status === 'canceled' ? 'canceled' : 'active';
        const prev = sub.period_end ? new Date(sub.period_end) : null;
        const moved = await tx.query(
          `update plus_subscriptions set status = $2, period_end = $3, updated_at = now() where id = $1 and (period_end = $4::timestamptz or (period_end is null and $4::timestamptz is null))`,
          [sub.id, status, end, prev],
        );
        if (!moved.rowCount && attempt < 5) continue;
        if (pay.kind === 'initial') {
          // a new subscription replaces an older one that is still running (e.g. bought again after canceling)
          const replaced = await tx.query<{ recurring_id: string | null; auto_renew: boolean }>(
            `update plus_subscriptions set status = 'canceled', auto_renew = false, updated_at = now() where user_id = $1 and id <> $2 and status = 'active' returning recurring_id, auto_renew`,
            [sub.user_id, sub.id],
          );
          // and MyFatoorah stops charging for the old one (best effort: the new one is already paid)
          for (const old of replaced.rows)
            if (old.recurring_id && old.auto_renew && this.cfg.client)
              void this.cfg.client.cancelRecurringPayment(old.recurring_id).catch((e: unknown) => console.error('[plus] cancel of a replaced subscription failed', e instanceof Error ? e.message : e));
        }
        await this.refreshAccess(sub.user_id, tx);
        return 'paid';
      }
    });
  }

  // -------------------------------------------------------------------------------------------- cancel / expire / renewals
  /** stop renewals; PLUS stays until the end of the paid period */
  async cancel(userId: string): Promise<void> {
    const sub = (await this.db.query<SubRow>(`select * from plus_subscriptions where user_id = $1 and status = 'active' order by period_end desc limit 1`, [userId])).rows[0];
    if (!sub) throw new AppError('NOT_FOUND', 'ما عندك اشتراك فعّال.');
    if (sub.recurring_id && sub.auto_renew) {
      if (!this.cfg.client) throw new AppError('SERVER_ERROR', 'ما قدرنا نلغي التجديد هلأ. جرّب كمان شوي.');
      try {
        await this.cfg.client.cancelRecurringPayment(sub.recurring_id);
      } catch (e) {
        console.error('[plus] cancel failed', e instanceof Error ? e.message : e);
        throw new AppError('SERVER_ERROR', 'ما قدرنا نلغي التجديد هلأ. جرّب كمان شوي.');
      }
    }
    await this.db.query(`update plus_subscriptions set status = 'canceled', auto_renew = false, canceled_at = now(), updated_at = now() where id = $1`, [sub.id]);
  }

  /** subscriptions whose period ended are expired (access already ends by date; this keeps the status honest) */
  async expireDue(): Promise<void> {
    const r = await this.db.query<{ user_id: string }>(
      `update plus_subscriptions set status = 'expired', auto_renew = false, updated_at = now()
       where status in ('active', 'canceled', 'payment_failed') and period_end <= now() and not (status = 'active' and auto_renew) returning user_id`,
    );
    // an auto-renewing one past its end with no renewal for 3 days: MyFatoorah gave up (it retries daily)
    const r2 = await this.db.query<{ user_id: string }>(
      `update plus_subscriptions set status = 'expired', auto_renew = false, updated_at = now()
       where status = 'active' and auto_renew and period_end <= now() - interval '3 days' returning user_id`,
    );
    for (const x of [...r.rows, ...r2.rows]) await this.refreshAccess(x.user_id);
    await this.db.query(`update plus_subscriptions set status = 'expired', updated_at = now() where status = 'pending' and created_at < now() - interval '1 day'`);
  }

  /**
   * Catch up with MyFatoorah for auto-renewing subscriptions near or past their end (missed webhooks):
   * new paid renewal invoices are confirmed one by one, and a recurring that failed all retries is marked payment_failed.
   */
  async reconcile(): Promise<{ checked: number; renewed: number }> {
    const client = this.cfg.client;
    if (!client) return { checked: 0, renewed: 0 };
    const due = await this.db.query<SubRow>(`select * from plus_subscriptions where status = 'active' and auto_renew and recurring_id is not null and period_end < now() + interval '1 day'`);
    if (!due.rows.length) return { checked: 0, renewed: 0 };
    const all = await client.getRecurringPayments();
    const byId = new Map(all.map((r) => [r.RecurringId, r]));
    let renewed = 0;
    for (const sub of due.rows) {
      const r = byId.get(sub.recurring_id!);
      if (!r) continue;
      for (const inv of r.RecurringInvoices ?? []) {
        if (inv.InvoiceStatus !== 'Paid') continue;
        const known = await this.db.query(`select 1 from plus_payments where invoice_id = $1 and status = 'paid'`, [String(inv.InvoiceId)]);
        if (known.rowCount) continue;
        if ((await this.confirmByInvoiceId(String(inv.InvoiceId))) === 'paid') renewed++;
      }
      const status = r.RecurringStatus.toLowerCase();
      if (status === 'uncompleted') await this.db.query(`update plus_subscriptions set status = 'payment_failed', auto_renew = false, updated_at = now() where id = $1`, [sub.id]);
      else if (status === 'canceled') await this.db.query(`update plus_subscriptions set status = 'canceled', auto_renew = false, updated_at = now() where id = $1`, [sub.id]);
    }
    await this.expireDue();
    return { checked: due.rows.length, renewed };
  }

  /** a webhook arrived: find what it is about and re-check it with MyFatoorah (the payload itself is never trusted) */
  async webhook(body: unknown): Promise<void> {
    const b = (body ?? {}) as { Event?: { Code?: number }; Data?: { Invoice?: { Id?: unknown }; Recurring?: { Id?: unknown }; Payment?: { Invoice?: { Id?: unknown } } } };
    const invoiceId = b.Data?.Invoice?.Id ?? b.Data?.Payment?.Invoice?.Id;
    if (invoiceId != null && /^\d{1,20}$/.test(String(invoiceId))) {
      await this.confirmByInvoiceId(String(invoiceId));
      return;
    }
    if (b.Data?.Recurring?.Id != null) await this.reconcile();
  }

  // -------------------------------------------------------------------------------------------- admin
  /** is the key valid, which payment methods and currency does it have, and is Recurring enabled (from the last checkout)? */
  async diagnose(): Promise<{ configured: boolean; salesEnabled: boolean; keyWorks: boolean; methods: { id: number; name: string; currency: string }[]; recurring: boolean | null; error?: string }> {
    const client = this.cfg.client;
    if (!client) return { configured: false, salesEnabled: this.cfg.salesEnabled, keyWorks: false, methods: [], recurring: this.recurring };
    try {
      const r = await client.initiatePayment(PLUS_PLANS.weekly.price, this.cfg.currency);
      return { configured: true, salesEnabled: this.cfg.salesEnabled, keyWorks: true, methods: r.PaymentMethods.map((m) => ({ id: m.PaymentMethodId, name: m.PaymentMethodEn, currency: m.CurrencyIso })), recurring: this.recurring };
    } catch (e) {
      return { configured: true, salesEnabled: this.cfg.salesEnabled, keyWorks: false, methods: [], recurring: this.recurring, error: e instanceof Error ? e.message : String(e) };
    }
  }

  /**
   * Ask MyFatoorah directly whether Recurring is enabled: creates ONE unpaid test invoice with a RecurringModel
   * (nobody is charged; unpaid invoices expire) and records the answer.
   */
  async checkRecurring(): Promise<boolean> {
    const client = this.cfg.client;
    if (!client) throw new AppError('FORBIDDEN', 'MyFatoorah مش مربوط.');
    const p = PLUS_PLANS.weekly;
    try {
      const res = await client.executePayment({
        PaymentMethodId: this.cfg.paymentMethodId,
        InvoiceValue: p.price,
        DisplayCurrencyIso: this.cfg.currency,
        CustomerName: 'KHABSA recurring check',
        CallBackUrl: `${this.cfg.publicUrl}/api/plus/callback`,
        ErrorUrl: `${this.cfg.publicUrl}/api/plus/callback`,
        CustomerReference: 'recurring-check',
        RecurringModel: { RecurringType: p.recurringType, Iteration: 0, RetryCount: this.cfg.retryCount },
      });
      await this.setRecurring(true);
      // tidy up: the check's recurring never starts (its invoice stays unpaid), cancel it anyway
      if (res.RecurringId) await client.cancelRecurringPayment(res.RecurringId).catch(() => false);
      return true;
    } catch (e) {
      if (e instanceof MyFatoorahError && e.recurringDisabled) {
        await this.setRecurring(false);
        return false;
      }
      throw new AppError('SERVER_ERROR', `MyFatoorah: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
}
