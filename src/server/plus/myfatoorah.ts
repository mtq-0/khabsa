/**
 * Minimal MyFatoorah API v2 client (server only; the API key never leaves the server).
 * Docs: https://docs.myfatoorah.com/docs/execute-payment, /docs/get-payment-status, /docs/recurring-payment,
 * /docs/cancelrecurringpayment, /docs/getrecurringpayment.
 */

export interface MyFatoorahConfig {
  apiKey: string;
  /** https://apitest.myfatoorah.com (test) or the live base of the account's country, e.g. https://api.myfatoorah.com (Jordan, Kuwait...) */
  apiBase: string;
}

export type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body?: string; signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

interface Envelope<T> {
  IsSuccess: boolean;
  Message?: string | null;
  ValidationErrors?: { Name: string; Error: string }[] | null;
  Data: T | null;
}

export class MyFatoorahError extends Error {
  readonly validation: { Name: string; Error: string }[];
  readonly status: number;
  constructor(message: string, validation: { Name: string; Error: string }[] = [], status = 0) {
    super(message);
    this.validation = validation;
    this.status = status;
  }
  /** the account does not have MyFatoorah Recurring enabled (the API says so in the validation errors) */
  get recurringDisabled(): boolean {
    return this.validation.some((v) => v.Name === 'RecurringModel' && /not enabled/i.test(v.Error));
  }
}

export interface ExecutePaymentRequest {
  PaymentMethodId: number;
  InvoiceValue: number;
  DisplayCurrencyIso: string;
  CustomerName: string;
  CustomerEmail?: string;
  CallBackUrl: string;
  ErrorUrl: string;
  /** our reference (the payment row id): comes back on the invoice and in recurring invoices */
  CustomerReference: string;
  UserDefinedField?: string;
  Language?: 'ar' | 'en';
  InvoiceItems?: { ItemName: string; Quantity: number; UnitPrice: number }[];
  RecurringModel?: { RecurringType: 'Weekly' | 'Monthly'; Iteration: number; RetryCount: number };
}
export interface ExecutePaymentResult {
  InvoiceId: number;
  PaymentURL: string;
  RecurringId?: string | null;
}

export interface PaymentStatusResult {
  InvoiceId: number;
  InvoiceStatus: 'Pending' | 'Paid' | 'Canceled' | string;
  CustomerReference: string | null;
  UserDefinedField: string | null;
  InvoiceValue: number;
  InvoiceTransactions?: { PaymentId: string; TransactionStatus: string; TransactionDate?: string }[] | null;
}

export interface RecurringPaymentResult {
  RecurringId: string;
  RecurringStatus: string;
  IsActive: boolean;
  NextPayDate?: string | null;
  RecurringInvoices?: { InvoiceId: number; CustomerReference: string | null; InvoiceStatus: string; CreatedDate?: string }[] | null;
}

export interface PaymentMethod {
  PaymentMethodId: number;
  PaymentMethodEn: string;
  CurrencyIso: string;
}

export class MyFatoorahClient {
  private readonly cfg: MyFatoorahConfig;
  private readonly fetcher: FetchLike;
  constructor(cfg: MyFatoorahConfig, fetcher: FetchLike = (url, init) => fetch(url, init)) {
    this.cfg = cfg;
    this.fetcher = fetcher;
  }

  private async call<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
    const res = await this.fetcher(`${this.cfg.apiBase.replace(/\/$/, '')}${path}`, {
      method,
      headers: { Authorization: `Bearer ${this.cfg.apiKey}`, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
    let data: Envelope<T>;
    try {
      data = (await res.json()) as Envelope<T>;
    } catch {
      throw new MyFatoorahError(`MyFatoorah ${path}: HTTP ${res.status}`, [], res.status);
    }
    if (!data?.IsSuccess || data.Data == null) throw new MyFatoorahError(`MyFatoorah ${path}: ${data?.Message || 'failed'}`, data?.ValidationErrors ?? [], res.status);
    return data.Data;
  }

  initiatePayment(amount: number, currency: string): Promise<{ PaymentMethods: PaymentMethod[] }> {
    return this.call('POST', '/v2/InitiatePayment', { InvoiceAmount: amount, CurrencyIso: currency });
  }
  executePayment(req: ExecutePaymentRequest): Promise<ExecutePaymentResult> {
    return this.call('POST', '/v2/ExecutePayment', req);
  }
  getPaymentStatus(key: string, keyType: 'PaymentId' | 'InvoiceId'): Promise<PaymentStatusResult> {
    return this.call('POST', '/v2/GetPaymentStatus', { Key: key, KeyType: keyType });
  }
  async getRecurringPayments(): Promise<RecurringPaymentResult[]> {
    return (await this.call<{ RecurringPayment: RecurringPaymentResult[] | null }>('GET', '/v2/GetRecurringPayment')).RecurringPayment ?? [];
  }
  async cancelRecurringPayment(recurringId: string): Promise<boolean> {
    return !!(await this.call<boolean>('POST', `/v2/CancelRecurringPayment?recurringId=${encodeURIComponent(recurringId)}`));
  }
}
