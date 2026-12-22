// POST /api/pay/sent/  { id, secret, code }  →  the payment afterwards.
// Called when the paid order is in the ERP: writes the ERP's request number on the payment at Stripe, so the shop
// sees in its Stripe dashboard which request each payment belongs to. A payment is given a number once only.
import type { APIRoute } from 'astro';
import { json, readJson, refuse, stripeRefused } from '../../../lib/pay/http';
import { findIntent, ORDER_TAG, viewOf } from '../../../lib/pay/payment';
import { stripeSettings, tagIntent } from '../../../lib/pay/stripe';

export const prerender = false;

/** A request number as the ERP writes it (LR-…) */
const isCode = (code: unknown): code is string => typeof code === 'string' && /^[A-Za-z0-9-]{1,40}$/.test(code);

export const POST: APIRoute = async ({ request }) => {
  const settings = stripeSettings();
  if (!settings) return refuse('closed', 503);
  const body = await readJson(request);
  try {
    const intent = await findIntent(settings, body?.id, body?.secret);
    if (!intent) return refuse('unknown', 404);
    const payment = viewOf(intent);
    if (payment.state !== 'paid' || payment.order || !isCode(body?.code)) return json(payment);
    return json(viewOf(await tagIntent(settings, intent.id, { [ORDER_TAG]: body.code })));
  } catch (error) {
    return stripeRefused('sent', error);
  }
};
