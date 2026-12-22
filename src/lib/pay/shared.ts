// What the order page and the payment endpoints (src/pages/api/pay) say to each other. Nothing here is secret:
// this file is part of the page's script too.
import type { Pt } from '../labels/nest';
import type { LabelRequest } from '../labels/quote';

/** The endpoints, each called as `${PAY_API}/<name>/` with a JSON body */
export const PAY_API = '/api/pay';

/** PromptPay through Stripe takes 10 to 999,999.99 baht */
export const PAY_LIMITS = { minBaht: 10, maxBaht: 999_999.99, emailLength: 100 };

/** What the server needs to work the price out again */
export interface PayOrder {
  request: LabelRequest;
  /** The cut line of a label cut along the customer's picture (cm) */
  outline?: Pt[];
}

/** waiting = the QR code is still to be paid; failed = cancelled, run out, refused or refunded */
export type PayState = 'waiting' | 'paid' | 'failed';

/** A payment as the server tells the page. `id` and `secret` together are the page's right to ask about it again. */
export interface Payment {
  id: string;
  secret: string;
  state: PayState;
  /** Baht */
  amount: number;
  /** Made with a test key: no real money moves */
  test: boolean;
  /** The request it paid for, once that order is in the ERP */
  order: string | null;
  /** While waiting: the address of the QR code picture for the customer's bank app */
  qr?: string;
  /** While waiting, in test mode: Stripe's page that plays the bank */
  testPage?: string;
}

/** A payment that Stripe says is in, as the order carries it on */
export type Paid = Pick<Payment, 'id' | 'amount' | 'test'>;

/**
 * Why an endpoint said no. closed = the site takes no payments; order, email, amount = what the page sent;
 * stripe = Stripe did not go along; unknown = no such payment.
 */
export type PayRefusal = 'closed' | 'order' | 'email' | 'amount' | 'stripe' | 'unknown';

/** Stripe writes to this address when a refund needs the customer's bank account */
export const validEmail = (text: string): boolean => text.length <= PAY_LIMITS.emailLength && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text);
