// POST /api/pay/cancel/  { id, secret }  →  the payment afterwards.
// Calls off a QR code that is not paid yet, so nobody pays for an order that was dropped or changed. When the money
// came in at that very moment Stripe refuses, and the answer says "paid".
import type { APIRoute } from 'astro';
import { json, readJson, refuse, stripeRefused } from '../../../lib/pay/http';
import { findIntent, viewOf } from '../../../lib/pay/payment';
import { cancelIntent, readIntent, stripeSettings } from '../../../lib/pay/stripe';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  const settings = stripeSettings();
  if (!settings) return refuse('closed', 503);
  const body = await readJson(request);
  try {
    const intent = await findIntent(settings, body?.id, body?.secret);
    if (!intent) return refuse('unknown', 404);
    if (viewOf(intent).state !== 'waiting') return json(viewOf(intent));
    // whatever Stripe says to the cancelling, the answer is the payment as it stands after it
    await cancelIntent(settings, intent.id).catch(() => {});
    return json(viewOf(await readIntent(settings, intent.id)));
  } catch (error) {
    return stripeRefused('cancel', error);
  }
};
