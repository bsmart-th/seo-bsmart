// BUILD ONLY. Does this build of the site take payments? Asked where a page is built (the top of an .astro file),
// never in a script that runs in the browser: the answer depends on the shop's Stripe key.
import { orderConfig } from '../labels/order/config';
import { stripeSettings } from './stripe';

/** A payment belongs to a real order (labels/order/config.ts) and needs the shop's Stripe key (stripe.ts) */
export const takesPayments = (): boolean => orderConfig !== null && stripeSettings() !== null;
