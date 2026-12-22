// SERVER ONLY. What an order costs, worked out again from the catalogue the page itself uses (labels/catalog.ts,
// labels/quote.ts): the amount a customer is asked to pay never comes from the browser.
import { LIMITS, MATERIALS, SHAPES } from '../labels/catalog';
import { nestOnSheet, prepareNestCm, type Pt } from '../labels/nest';
import { formatNumber as n, quoteLabel, type LabelQuote, type LabelRequest, type QuoteResult } from '../labels/quote';
import type { PayOrder } from './shared';

/** The order page thins a cut line to 400 points (labels/outline/trace.ts) */
const OUTLINE_MAX_POINTS = 1000;

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

function readOutline(input: unknown): Pt[] | null {
  if (!Array.isArray(input) || input.length < 3 || input.length > OUTLINE_MAX_POINTS) return null;
  const points = input.every((p) => Array.isArray(p) && p.length === 2 && p.every((v) => isNumber(v) && v >= 0 && v <= LIMITS.sizeMaxCm));
  return points ? (input as Pt[]) : null;
}

/** The order as the page sent it. null = not an order the page could have made. */
export function readOrder(input: unknown): PayOrder | null {
  if (!input || typeof input !== 'object') return null;
  const { request, outline } = input as { request?: unknown; outline?: unknown };
  if (!request || typeof request !== 'object') return null;
  const { materialId, shape, widthCm, heightCm, quantity, unit } = request as Record<keyof LabelRequest, unknown>;
  // looked up by exact id: findMaterial() falls back to the first material
  const material = MATERIALS.find((m) => m.id === materialId);
  const shapeId = SHAPES.find((s) => s.id === shape)?.id;
  if (!material || !shapeId || !isNumber(widthCm) || !isNumber(heightCm) || !isNumber(quantity)) return null;
  if (unit !== 'label' && unit !== 'sheet') return null;
  const label: LabelRequest = { materialId: material.id, shape: shapeId, widthCm, heightCm, quantity, unit };
  if (outline === undefined || outline === null) return { request: label };
  // only a label cut along the artwork has a cut line
  const cutLine = shapeId === 'free' ? readOutline(outline) : null;
  return cutLine && { request: label, outline: cutLine };
}

/** The same sum as on the order page: a cut line is laid out by its real outline, as labels/picture.ts does there */
export function priceOrder({ request, outline }: PayOrder): QuoteResult {
  return quoteLabel(request, outline && ((area) => nestOnSheet(prepareNestCm(outline, area.gap), area.W, area.H)));
}

/** How the payment is named in the shop's Stripe dashboard */
export function describeOrder(request: LabelRequest, quote: LabelQuote): { description: string; metadata: Record<string, string> } {
  const shape = SHAPES.find((s) => s.id === request.shape)!.name;
  const size = request.shape === 'circle' ? `วงกลม ${n(request.widthCm, 2)} ซม.` : `${n(request.widthCm, 2)} × ${n(request.heightCm, 2)} ซม. ${shape}`;
  const labels = request.unit === 'sheet' ? quote.capacity : request.quantity;
  return {
    description: `สั่งฉลากออนไลน์: ${quote.material.name} ${size} ${n(labels)} ดวง (${n(quote.sheets)} แผ่น)`,
    metadata: {
      source: 'label-order',
      material: quote.material.name,
      size,
      labels: String(labels),
      sheets: String(quote.sheets),
      labels_price: String(quote.total),
      shipping: String(quote.shipping),
    },
  };
}
