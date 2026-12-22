// Turns the order on the page into the request the ERP takes. The ERP lays the sheet out again by itself and
// keeps no price from here: what the website showed the customer travels in the note for the sales team.
import type { Paid } from '../../pay/shared';
import { CUTS, SHIPPING } from '../catalog';
import type { PictureCut } from '../picture';
import { formatNumber as n, type LabelQuote, type LabelRequest } from '../quote';
import type { ErpLabel, ErpRequest, LabelOptions } from './erp';

export interface OrderFacts {
  /** Sizes as worked out: a label cut along a picture has the size of its cut line */
  request: LabelRequest;
  quote: LabelQuote;
  /** The cut line found in the customer's picture, or null */
  cut: PictureCut | null;
  /** id of the cutting choice (CUTS) */
  cutting: string;
  /** Name of the file the customer gave as the design (step 2). null = they ask the team for a design. */
  design: string | null;
  /** What the customer wants designed, in their words. null = they have a design. */
  brief: string | null;
  /** How many files go with the order, the design among them */
  files: number;
  address: string;
  /** The PromptPay payment Stripe confirmed for this order (pay.ts). null = not paid on the page. */
  paid: Paid | null;
  /** Given for the payment. '' = none. */
  email: string;
}

const ERP_SHAPE = { rect: 'RECT', circle: 'CIRCLE', free: 'FREE' } as const;
const round2 = (value: number) => Math.round(value * 100) / 100;
const plain = (text: string) => text.trim().replace(/\s+/g, ' ').toLowerCase();
/** A file name in the note: a very long one is cut, the ERP's note has room for 2,000 characters */
const short = (name: string) => (name.length > 80 ? `${name.slice(0, 77)}…` : name);

/**
 * The ERP's product and option for a material. The two are matched by name: a material in catalog.ts must be
 * called exactly what the option of the ERP's label product is called.
 */
export function findOption(options: LabelOptions, materialName: string): Pick<ErpLabel, 'itemId' | 'optionId'> | null {
  for (const product of options.products) {
    const option = product.options.find((o) => plain(o.name) === plain(materialName));
    if (option) return { itemId: product.itemId, optionId: option.optionId };
  }
  return null;
}

/** The note the sales team reads with the request: everything the ERP's request has no field for */
function detail({ request, quote, cut, cutting, design, brief, files, address, paid, email }: OrderFacts): string {
  const bySheet = request.unit === 'sheet';
  return [
    'สั่งจากหน้าเว็บ (สั่งฉลากออนไลน์)',
    `วัสดุ: ${quote.material.name}`,
    `การตัด: ${CUTS.find((c) => c.id === cutting)?.name ?? '-'}`,
    bySheet
      ? `ลูกค้าสั่งเป็นแผ่น: ${n(quote.sheets)} แผ่น (หน้าเว็บคิดได้ ${n(quote.capacity)} ดวง)`
      : `ลูกค้าสั่งเป็นดวง: ${n(request.quantity)} ดวง (หน้าเว็บคิดได้ ${n(quote.sheets)} แผ่น)`,
    `ราคาที่หน้าเว็บแสดง: ${n(quote.total)} บาท (${n(quote.sheets)} แผ่น × ${n(quote.pricePerSheet)} บาท)`,
    quote.shipping
      ? `ค่าส่งที่หน้าเว็บแสดง: ${n(quote.shipping)} บาท รวมเป็น ${n(quote.totalWithShipping)} บาท`
      : `ค่าส่งที่หน้าเว็บแสดง: ฟรี (สั่ง ${n(SHIPPING.freeFromSheets)} แผ่นขึ้นไป)`,
    // the ERP does not check this line with Stripe: the code is there to look the payment up in the shop's Stripe dashboard
    paid === null
      ? ''
      : paid.test
        ? `ทดสอบระบบชำระเงิน ยังไม่ใช่เงินจริง: ${n(paid.amount, 2)} บาท รหัส ${paid.id}`
        : `ชำระแล้วทางพร้อมเพย์ (Stripe): ${n(paid.amount, 2)} บาท รหัสการชำระ ${paid.id}`,
    email ? `อีเมลลูกค้า: ${email}` : '',
    // the design is the first file of the request; any others were added beside it
    design === null ? '' : `ไฟล์แบบงาน: ${short(design)}${files > 1 ? ` และไฟล์เพิ่มอีก ${n(files - 1)} ไฟล์` : ''}`,
    request.shape === 'free' && !cut ? 'ตัดตามรูปงาน แต่ไม่มีรูปให้หาเส้นตัด ขนาดที่ส่งมาคือกรอบที่ลูกค้าพิมพ์' : '',
    brief === null ? '' : `ลูกค้ายังไม่มีแบบ ขอให้ทีมงานช่วยออกแบบ สิ่งที่อยากได้: ${brief}`,
    brief !== null && files > 0 ? `ไฟล์ที่แนบ ${n(files)} ไฟล์เป็นรูปตัวอย่างหรือข้อมูลประกอบการออกแบบ ไม่ใช่ไฟล์งานพร้อมพิมพ์` : '',
    `ที่อยู่จัดส่ง: ${address}`,
  ].filter(Boolean).join('\n');
}

export function erpRequest(facts: OrderFacts, ids: Pick<ErpLabel, 'itemId' | 'optionId'>): ErpRequest {
  const { request, quote, cut } = facts;
  return {
    jobType: 'LABEL',
    detail: detail(facts),
    label: {
      ...ids,
      shape: ERP_SHAPE[request.shape],
      widthCm: round2(request.widthCm),
      heightCm: round2(request.heightCm),
      // the ERP counts labels: an order by the sheet asks for every label those sheets hold
      quantity: request.unit === 'sheet' ? quote.capacity : request.quantity,
      ...(cut && { outline: cut.outline }),
    },
  };
}
