// SERVER ONLY. What the payment endpoints (src/pages/api/pay) share: reading the page's JSON and answering in JSON.
import type { PayRefusal } from './shared';
import { StripeError } from './stripe';

/** An order with the longest cut line is about 40,000 characters */
const BODY_MAX = 100_000;

export const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

export const refuse = (error: PayRefusal, status: number): Response => json({ error }, status);

/**
 * The JSON object the page posted. null = anything else.
 * Only "application/json" is read: a browser asks first before it lets another site send that, and nothing here says yes.
 */
export async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  if (!(request.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) return null;
  const text = await request.text().catch(() => '');
  if (!text || text.length > BODY_MAX) return null;
  try {
    const value: unknown = JSON.parse(text);
    return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Stripe did not go along: the reason goes to the server's log, the page is told only that it did not work */
export function stripeRefused(where: string, error: unknown): Response {
  // Stripe's words about a key it refuses quote part of that key: they are left out of the log
  if (error instanceof StripeError) console.error(`pay/${where}: Stripe ${error.status} ${error.code}`, error.status === 401 ? '' : error.message);
  else console.error(`pay/${where}:`, error);
  return refuse('stripe', 502);
}
