// SERVER ONLY. The few calls to Stripe that a PromptPay payment needs, made with the shop's secret key.
// No Stripe package: the API is plain HTTPS with form fields. The settings are read when a request comes in:
//   STRIPE_SECRET_KEY  the shop's secret key. A test key (sk_test_…) moves no real money. Without a key the
//                      site takes no payments and the order page works as it did before.
//   STRIPE_API_BASE    tests only: the address of a stand-in that answers in Stripe's place. Ignored with a live key.
// A payment is created and confirmed in one call, and Stripe answers with the QR code for the customer's bank app.
// NOT YET RUN AGAINST STRIPE ITSELF: the shop had no Stripe account when this was written (2026-12-21). Stripe's
// PromptPay guide shows the confirm step in the browser only; doing it here follows the general API reference.
import { getSecret } from 'astro:env/server';

const STRIPE = 'https://api.stripe.com';
const TIMEOUT_MS = 15_000;
const INTENTS = 'payment_intents';

export interface StripeSettings {
  key: string;
  /** No slash at the end */
  api: string;
}

/** null = no key: the site takes no payments */
export function stripeSettings(): StripeSettings | null {
  const key = (getSecret('STRIPE_SECRET_KEY') ?? '').trim();
  if (!key) return null;
  const standIn = (getSecret('STRIPE_API_BASE') ?? '').trim().replace(/\/+$/, '');
  // a stand-in never sees the key that moves real money
  return { key, api: standIn && /^(sk|rk)_test_/.test(key) ? standIn : STRIPE };
}

/** The part of Stripe's PaymentIntent that is read here */
export interface Intent {
  id: string;
  client_secret: string;
  status: string;
  /** Satang */
  amount: number;
  amount_received: number;
  currency: string;
  livemode: boolean;
  metadata: Record<string, string> | null;
  next_action: { promptpay_display_qr_code?: { image_url_png?: string; hosted_instructions_url?: string } } | null;
  /** The charge that paid it: whole when asked for (readIntent), otherwise its id */
  latest_charge: { amount_refunded: number } | string | null;
}

/** status 0 = Stripe could not be reached */
export class StripeError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}

type Fields = Record<string, string>;

async function call(settings: StripeSettings, method: 'GET' | 'POST', path: string, fields?: Fields): Promise<Intent> {
  let response: Response;
  try {
    response = await fetch(`${settings.api}/v1/${path}`, {
      method,
      headers: { Authorization: `Bearer ${settings.key}`, ...(fields && { 'Content-Type': 'application/x-www-form-urlencoded' }) },
      body: fields && new URLSearchParams(fields).toString(),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new StripeError(0, '', 'Stripe could not be reached');
  }
  const payload = (await response.json().catch(() => null)) as (Intent & { error?: { code?: string; message?: string } }) | null;
  if (!response.ok || !payload) throw new StripeError(response.status, payload?.error?.code ?? '', payload?.error?.message ?? '');
  return payload;
}

const metadataFields = (metadata: Fields): Fields => Object.fromEntries(Object.entries(metadata).map(([key, value]) => [`metadata[${key}]`, value]));

/** An id as Stripe writes it: it becomes part of an address, so nothing else is let through */
export const isIntentId = (id: unknown): id is string => typeof id === 'string' && /^pi_[A-Za-z0-9]{1,200}$/.test(id);

/** `email`: Stripe writes to the customer there when a refund needs their bank account */
export function createPromptPay(settings: StripeSettings, payment: { satang: number; email: string; description: string; metadata: Fields }): Promise<Intent> {
  return call(settings, 'POST', INTENTS, {
    amount: String(payment.satang),
    currency: 'thb',
    'payment_method_types[]': 'promptpay',
    'payment_method_data[type]': 'promptpay',
    'payment_method_data[billing_details][email]': payment.email,
    confirm: 'true',
    description: payment.description,
    ...metadataFields(payment.metadata),
  });
}

/** With its charge, which says whether the money was given back since */
export const readIntent = (settings: StripeSettings, id: string) => call(settings, 'GET', `${INTENTS}/${id}?expand[]=latest_charge`);

/** Stripe refuses once the money is in */
export const cancelIntent = (settings: StripeSettings, id: string) => call(settings, 'POST', `${INTENTS}/${id}/cancel`, {});

export const tagIntent = (settings: StripeSettings, id: string, metadata: Fields) => call(settings, 'POST', `${INTENTS}/${id}`, metadataFields(metadata));
