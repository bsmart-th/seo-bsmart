// Turns what the customer typed into: labels per sheet, sheets needed and the price.
import { MATERIALS, LIMITS, DEFAULT_REQUEST, SHIPPING, type LabelMaterial, type LabelShape, type PriceTier } from './catalog';
import { circleOnSheet, cmToU, mmToU, rectOnSheet, type SheetLayout } from './layout';

/** What the customer counts the order in: single labels, or whole sheets of labels */
export type QuantityUnit = 'label' | 'sheet';

export interface LabelRequest {
  materialId: string;
  shape: LabelShape;
  widthCm: number;
  heightCm: number;
  quantity: number;
  /** What `quantity` counts. Not set = labels. */
  unit?: QuantityUnit;
}

export interface LabelQuote {
  material: LabelMaterial;
  layout: SheetLayout;
  piecesPerSheet: number;
  sheets: number;
  /** Labels on all the sheets together (when ordering by label, the last sheet is usually not full) */
  capacity: number;
  pricePerSheet: number;
  /** The labels alone: sheets × price per sheet */
  total: number;
  /** Delivery of the order (shippingFor). 0 = free. */
  shipping: number;
  /** What the customer pays: the labels and their delivery */
  totalWithShipping: number;
  /** The next cheaper price step and how many more sheets reach it */
  next: { moreSheets: number; price: number } | null;
}

export type QuoteResult =
  | { ok: true; quote: LabelQuote }
  | { ok: false; reason: 'incomplete' | 'size' | 'quantity' | 'too-large' | 'picture' };

/** The part of a sheet that can be printed and the space between two labels, in 0.1 mm */
export interface SheetArea {
  W: number;
  H: number;
  gap: number;
}

export const findMaterial = (id: string): LabelMaterial => MATERIALS.find((m) => m.id === id) ?? MATERIALS[0];

/** Delivery of an order of this many sheets, in baht (catalog.ts SHIPPING). 0 = free. */
export const shippingFor = (sheets: number): number => (sheets >= SHIPPING.freeFromSheets ? 0 : SHIPPING.fee);

export function tierFor(tiers: PriceTier[], sheets: number): PriceTier {
  return [...tiers].reverse().find((t) => sheets >= t.minSheets) ?? tiers[0];
}

/**
 * `layoutFor` replaces the built-in layout. The order page passes the one that follows the outline of the
 * customer's picture (nest.ts); without it a label cut along the artwork is laid out by the box round it.
 */
export function quoteLabel(request: LabelRequest, layoutFor?: (area: SheetArea) => SheetLayout): QuoteResult {
  const { widthCm, heightCm, quantity, shape } = request;
  if ([widthCm, heightCm, quantity].some((n) => Number.isNaN(n))) return { ok: false, reason: 'incomplete' };
  if ([widthCm, heightCm].some((n) => n < LIMITS.sizeMinCm || n > LIMITS.sizeMaxCm)) return { ok: false, reason: 'size' };
  if (!Number.isInteger(quantity) || quantity < 1) return { ok: false, reason: 'quantity' };

  const material = findMaterial(request.materialId);
  const { sheet } = material;
  const margin = mmToU(sheet.marginMm);
  const gap = mmToU(sheet.gapMm);
  const W = cmToU(sheet.widthCm) - 2 * margin;
  const H = cmToU(sheet.lengthCm) - 2 * margin;
  const layout = layoutFor
    ? layoutFor({ W, H, gap })
    : shape === 'circle'
      ? circleOnSheet(W, H, cmToU(widthCm), gap)
      : rectOnSheet(W, H, cmToU(widthCm), cmToU(heightCm), gap);
  if (layout.count === 0) return { ok: false, reason: 'too-large' };

  const sheets = request.unit === 'sheet' ? quantity : Math.ceil(quantity / layout.count);
  if (sheets * layout.count > LIMITS.quantityMax + layout.count - 1) return { ok: false, reason: 'quantity' };
  const tier = tierFor(material.tiers, sheets);
  const nextTier = material.tiers.find((t) => t.minSheets > sheets);
  const total = sheets * tier.price;
  const shipping = shippingFor(sheets);
  return {
    ok: true,
    quote: {
      material,
      layout,
      piecesPerSheet: layout.count,
      sheets,
      capacity: sheets * layout.count,
      pricePerSheet: tier.price,
      total,
      shipping,
      totalWithShipping: total + shipping,
      next: nextTier ? { moreSheets: nextTier.minSheets - sheets, price: nextTier.price } : null,
    },
  };
}

export const REASON_TEXT: Record<Exclude<QuoteResult, { ok: true }>['reason'], string> = {
  incomplete: 'ใส่ขนาดและจำนวน แล้วราคาจะขึ้นตรงนี้',
  size: 'ขนาดต้องเป็นตัวเลข 0.1 – 10,000 ซม.',
  quantity: 'จำนวนต้องเป็นจำนวนเต็ม ตั้งแต่ 1 และรวมไม่เกิน 1,000,000 ดวง',
  'too-large': 'ชิ้นงานใหญ่กว่าแผ่นวัสดุ ลองลดขนาดลง หรือถามทีมงานทาง LINE',
  picture: 'ยังไม่มีเส้นตัดจากรูป ดูที่ข้อ 3 แล้วราคาจะขึ้นตรงนี้',
};

/**
 * Said with every price of a label cut along the artwork: the shop measures the real file and lays the sheet out
 * again, so the count per sheet can move. What moves with it depends on the unit of the order.
 * Without a picture the count comes from the box round the label, which is rougher still.
 */
export function estimateNote(unit: QuantityUnit, hasPicture: boolean): string {
  const moves = unit === 'sheet' ? 'จำนวนดวงที่ได้อาจเปลี่ยนตาม' : 'จำนวนแผ่นกับราคาอาจเปลี่ยนตาม';
  return (
    `งานตัดตามรูปงานต้องวัดจากไฟล์งานจริงอีกครั้ง แต่ละแผ่นจึงอาจวางได้มากหรือน้อยกว่านี้ และ${moves} ` +
    `ทีมงานจะแจ้งตัวเลขจริงให้ยืนยันก่อนผลิต` +
    (hasPicture ? '' : ' ใส่แบบเป็นรูปที่ข้อ 2 แล้วตัวเลขจะใกล้เคียงขึ้น')
  );
}

export const formatNumber =(n: number, digits = 0): string => n.toLocaleString('th-TH', { maximumFractionDigits: digits });

/** A number typed in a text box. Empty or not a number = NaN. */
export function parseNumber(text: string): number {
  const t = text.trim().replace(/,/g, '');
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : Number.NaN;
}

const SHAPE_IDS: LabelShape[] = ['rect', 'circle', 'free'];

/** The request as a link, so the bar on the home page can hand its values to the order page */
export function toQuery(r: LabelRequest): string {
  return new URLSearchParams({
    m: r.materialId,
    s: r.shape,
    w: String(r.widthCm),
    h: String(r.heightCm),
    q: String(r.quantity),
    ...(r.unit === 'sheet' ? { u: 'sheet' } : {}),
  }).toString();
}

export function fromQuery(search: string): LabelRequest {
  const p = new URLSearchParams(search);
  const number = (key: string, fallback: number) => {
    const n = parseNumber(p.get(key) ?? '');
    return Number.isNaN(n) ? fallback : n;
  };
  const shape = SHAPE_IDS.find((s) => s === p.get('s')) ?? DEFAULT_REQUEST.shape;
  const widthCm = number('w', DEFAULT_REQUEST.widthCm);
  return {
    materialId: findMaterial(p.get('m') ?? DEFAULT_REQUEST.materialId).id,
    shape,
    widthCm,
    heightCm: shape === 'circle' ? widthCm : number('h', DEFAULT_REQUEST.heightCm),
    quantity: number('q', DEFAULT_REQUEST.quantity),
    unit: p.get('u') === 'sheet' ? 'sheet' : 'label',
  };
}
