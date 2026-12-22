// SERVER ONLY. Stripe's answer turned into what the page is told (shared.ts), and the look-up every endpoint
// after "create" starts with.
import type { Payment, PayState } from './shared';
import { isIntentId, readIntent, StripeError, type Intent, type StripeSettings } from './stripe';

/** metadata key that holds the ERP's request number once the order is in */
export const ORDER_TAG = 'order';

function stateOf(intent: Intent): PayState {
  const charge = intent.latest_charge;
  const refunded = typeof charge === 'object' && charge !== null && charge.amount_refunded > 0;
  // paid = Stripe holds the whole amount, in baht, and has given none of it back
  if (intent.status === 'succeeded') return intent.currency === 'thb' && intent.amount_received >= intent.amount && !refunded ? 'paid' : 'failed';
  return intent.status === 'requires_action' || intent.status === 'processing' ? 'waiting' : 'failed';
}

export function viewOf(intent: Intent): Payment {
  const state = stateOf(intent);
  const code = intent.next_action?.promptpay_display_qr_code;
  const test = !intent.livemode;
  return {
    id: intent.id,
    secret: intent.client_secret,
    state,
    amount: intent.amount / 100,
    test,
    order: intent.metadata?.[ORDER_TAG] || null,
    ...(state === 'waiting' && code?.image_url_png && { qr: code.image_url_png }),
    ...(state === 'waiting' && test && code?.hosted_instructions_url && { testPage: code.hosted_instructions_url }),
  };
}

/**
 * The payment the page asks about. null = no such payment, or the page does not hold its secret.
 * Throws StripeError when Stripe cannot say.
 */
export async function findIntent(settings: StripeSettings, id: unknown, secret: unknown): Promise<Intent | null> {
  if (!isIntentId(id) || typeof secret !== 'string' || !secret) return null;
  try {
    const intent = await readIntent(settings, id);
    return intent.client_secret === secret ? intent : null;
  } catch (error) {
    if (error instanceof StripeError && error.status === 404) return null;
    throw error;
  }
}
