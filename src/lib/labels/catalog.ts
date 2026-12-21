// The ERP's settings for the online label order, COPIED BY HAND from the production ERP on 2026-12-10
// (product "ฉลากสินค้า"): option names, sheet size, spacing and the general-customer price per sheet.
// The ERP lays every order out again with its own settings, so a number changed there must be changed here
// too, or the page shows the customer another count than the ERP gives the sales team.
// The real build must read these from the ERP, so sizes and prices are changed in one place only.
// A real order (order/payload.ts) finds the ERP's material by `name`: it must be spelled as the ERP's option is.

export type LabelShape = 'rect' | 'circle' | 'free';

/** Baht per sheet once the order reaches this many sheets */
export interface PriceTier {
  minSheets: number;
  price: number;
}

export interface Sheet {
  widthCm: number;
  lengthCm: number;
  /** Unprinted edge on every side */
  marginMm: number;
  /** Space between two labels */
  gapMm: number;
}

/** How a material looks, for the sheet drawing (finish.ts): a plain white sheet, or brown paper */
export type Finish = 'white' | 'kraft';

export interface LabelMaterial {
  id: string;
  name: string;
  hint: string;
  /** Not in the ERP: the real build has to say which ERP option is the brown paper */
  finish: Finish;
  sheet: Sheet;
  tiers: PriceTier[];
}

export const LABEL_ORDER_URL = '/order/labels/';
/** The customer's own requests. Kept under the order page: LINE lets a LIFF app log in only at its endpoint address or below. */
export const LABEL_REQUESTS_URL = '/order/labels/requests/';

// ERP: วัสดุ → ขนาดวัสดุ / ขอบ / ระยะห่าง, the same for all five materials
const A3: Sheet = { widthCm: 29.7, lengthCm: 42, marginMm: 0, gapMm: 3 };

const tiers = (...prices: number[]): PriceTier[] =>
  [1, 100, 500, 1000, 2000].map((minSheets, i) => ({ minSheets, price: prices[i] }));

export const MATERIALS: LabelMaterial[] = [
  { id: 'pp-gloss', name: 'PP ขาวเงา', hint: 'กันน้ำ ผิวมันเงา สีสด', finish: 'white', sheet: A3, tiers: tiers(55, 50, 45, 40, 35) },
  { id: 'pp-matte', name: 'PP ขาวด้าน', hint: 'กันน้ำ ผิวด้าน ไม่สะท้อนแสง', finish: 'white', sheet: A3, tiers: tiers(55, 50, 45, 40, 35) },
  { id: 'pp-clear', name: 'PP ใส', hint: 'กันน้ำ เนื้อใส เห็นสีบรรจุภัณฑ์', finish: 'white', sheet: A3, tiers: tiers(55, 50, 45, 40, 35) },
  { id: 'paper-gloss', name: 'กระดาษขาวเงา', hint: 'สินค้าแห้ง เก็บในอุณหภูมิห้อง', finish: 'white', sheet: A3, tiers: tiers(40, 35, 30, 25, 23) },
  { id: 'kraft', name: 'คราฟท์ 70 แกรม', hint: 'กระดาษสีน้ำตาล โทนธรรมชาติ', finish: 'kraft', sheet: A3, tiers: tiers(45, 40, 35, 30, 28) },
];

export const SHAPES: { id: LabelShape; name: string }[] = [
  { id: 'rect', name: 'สี่เหลี่ยม' },
  { id: 'circle', name: 'วงกลม' },
  { id: 'free', name: 'ตามรูปงาน' },
];

// The ERP's product also has "ไม่ไดคัท" (printed sheets, not cut). It is not offered on the website (user's decision, 2026-12-10).
export const CUTS = [
  { id: 'diecut', name: 'ไดคัทตามแบบ', hint: 'ตัดตามรูปทรง ลอกใช้ได้ทีละดวง' },
  { id: 'pieces', name: 'ตัดเป็นชิ้น', hint: 'ตัดแยกออกมาเป็นดวง' },
] as const;

/**
 * Delivery by post, the shop's rule of 2026-12-21: one fee for an order, free from this many sheets.
 * Not in the ERP: the sales team adds the fee to the quotation by hand.
 */
export const SHIPPING = { fee: 200, freeFromSheets: 200 };

/** Same limits as the ERP's material calculator */
export const LIMITS = { sizeMinCm: 0.1, sizeMaxCm: 10_000, quantityMax: 1_000_000 };

export const DEFAULT_REQUEST = { materialId: 'pp-gloss', shape: 'rect' as LabelShape, widthCm: 5, heightCm: 5, quantity: 100 };
