// POST /api/pay/status/  { id, secret }  →  the payment as Stripe has it at this moment.
// The page asks this again and again while the QR code is up, and once more before any order is sent as paid.
import type { APIRoute } from 'astro';
import { json, readJson, refuse, stripeRefused } from '../../../lib/pay/http';
import { findIntent, viewOf } from '../../../lib/pay/payment';
import { stripeSettings } from '../../../lib/pay/stripe';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  const settings = stripeSettings();
  if (!settings) return refuse('closed', 503);
  const body = await readJson(request);
  try {
    const intent = await findIntent(settings, body?.id, body?.secret);
    return intent ? json(viewOf(intent)) : refuse('unknown', 404);
  } catch (error) {
    return stripeRefused('status', error);
  }
};
