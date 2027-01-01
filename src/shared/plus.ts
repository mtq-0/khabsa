/** KHABSA PLUS: the plans and the subscription shapes shared by the server and the client. */

export type PlusPlanId = 'weekly' | 'monthly';

export interface PlusPlan {
  id: PlusPlanId;
  name: string;
  /** price in the account currency (JOD in production) */
  price: number;
  /** MyFatoorah RecurringType */
  recurringType: 'Weekly' | 'Monthly';
}

export const PLUS_PLANS: Record<PlusPlanId, PlusPlan> = {
  weekly: { id: 'weekly', name: 'أسبوعي', price: 1.49, recurringType: 'Weekly' },
  monthly: { id: 'monthly', name: 'شهري', price: 4.99, recurringType: 'Monthly' },
};
export const isPlusPlan = (v: unknown): v is PlusPlanId => v === 'weekly' || v === 'monthly';

/** end of one paid period that starts at `from` (weekly: 7 days, monthly: one calendar month) */
export function periodEnd(plan: PlusPlanId, from: Date): Date {
  const d = new Date(from.getTime());
  if (plan === 'weekly') d.setUTCDate(d.getUTCDate() + 7);
  else d.setUTCMonth(d.getUTCMonth() + 1);
  return d;
}

/**
 * pending: checkout started, not paid yet · active: paid (renews if autoRenew) · canceled: no more renewals, access until periodEnd
 * payment_failed: a renewal failed after all retries, access until periodEnd · expired: the period ended
 */
export type PlusStatus = 'pending' | 'active' | 'canceled' | 'payment_failed' | 'expired';

export interface PlusSubscriptionView {
  id: string;
  plan: PlusPlanId;
  status: PlusStatus;
  autoRenew: boolean;
  /** ISO date; null while pending */
  periodEnd: string | null;
  createdAt: string;
  canceledAt: string | null;
}

export interface PlusPaymentView {
  id: string;
  kind: 'initial' | 'renewal';
  amount: number;
  currency: string;
  status: 'pending' | 'paid' | 'failed' | 'canceled';
  createdAt: string;
  paidAt: string | null;
}

export interface PlusState {
  /** false: payments are not configured or sales are switched off on this server (nothing can be bought) */
  available: boolean;
  currency: string;
  plans: PlusPlan[];
  /** does the MyFatoorah account support automatic renewal? null: not checked yet */
  autoRenewSupported: boolean | null;
  /** the player has PLUS right now */
  active: boolean;
  subscription: PlusSubscriptionView | null;
  payments: PlusPaymentView[];
}
