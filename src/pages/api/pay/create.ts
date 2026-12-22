// POST /api/pay/create/  { order, email }  →  a payment with its QR code (lib/pay/shared.ts Payment).
// The amount is the order's total as worked out here, whatever the page showed.
import type { APIRoute } from 'astro';
import { json, readJson, refuse, stripeRefused } from '../../../lib/pay/http';
import { viewOf } from '../../../lib/pay/payment';
import { describeOrder, priceOrder, readOrder } from '../../../lib/pay/price';
import { PAY_LIMITS, validEmail } from '../../../lib/pay/shared';
import { cancelIntent, createPromptPay, stripeSettings } from '../../../lib/pay/stripe';
import type { QuoteResult } from '../../../lib/labels/quote';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  const settings = stripeSettings();
  if (!settings) return refuse('closed', 503);
  const body = await readJson(request);
  const order = readOrder(body?.order);
  if (!order) return refuse('order', 400);
  const email = typeof body?.email === 'string' ? body.email.trim() : '';
  if (!validEmail(email)) return refuse('email', 400);

  let result: QuoteResult;
  try {
    result = priceOrder(order);
  } catch {
    // a cut line the layout cannot work with
    return refuse('order', 400);
  }
  if (!result.ok) return refuse('order', 400);
  const amount = result.quote.totalWithShipping;
  if (amount < PAY_LIMITS.minBaht || amount > PAY_LIMITS.maxBaht) return refuse('amount', 400);

  try {
    const intent = await createPromptPay(settings, { satang: Math.round(amount * 100), email, ...describeOrder(order.request, result.quote) });
    const payment = viewOf(intent);
    if (payment.state === 'waiting' && payment.qr) return json(payment);
    // Stripe took the payment but gave no QR code to pay it with: of no use to the customer, so it is called off
    await cancelIntent(settings, intent.id).catch(() => {});
    return stripeRefused('create', new Error(`no QR code, status ${intent.status}`));
  } catch (error) {
    return stripeRefused('create', error);
  }
};
