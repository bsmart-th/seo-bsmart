// Turns the order on the page into the request the ERP takes. The ERP lays the sheet out again by itself and
// keeps no price from here: what the website showed the customer travels in the note for the sales team.
import { CUTS } from '../catalog';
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
  /** What the customer wants designed, in their words. null = they did not ask for a design. */
  brief: string | null;
  /** How many files go with the order */
  files: number;
  address: string;
}

const ERP_SHAPE = { rect: 'RECT', circle: 'CIRCLE', free: 'FREE' } as const;
const round2 = (value: number) => Math.round(value * 100) / 100;
const plain = (text: string) => text.trim().replace(/\s+/g, ' ').toLowerCase();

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
function detail({ request, quote, cut, cutting, brief, files, address }: OrderFacts): string {
  const bySheet = request.unit === 'sheet';
  return [
    'สั่งจากหน้าเว็บ (สั่งฉลากออนไลน์)',
    `วัสดุ: ${quote.material.name}`,
    `การตัด: ${CUTS.find((c) => c.id === cutting)?.name ?? '-'}`,
    bySheet
      ? `ลูกค้าสั่งเป็นแผ่น: ${n(quote.sheets)} แผ่น (หน้าเว็บคิดได้ ${n(quote.capacity)} ดวง)`
      : `ลูกค้าสั่งเป็นดวง: ${n(request.quantity)} ดวง (หน้าเว็บคิดได้ ${n(quote.sheets)} แผ่น)`,
    `ราคาที่หน้าเว็บแสดง: ${n(quote.total)} บาท (${n(quote.sheets)} แผ่น × ${n(quote.pricePerSheet)} บาท)`,
    request.shape === 'free' && !cut ? 'ตัดตามรูปงาน แต่ลูกค้ายังไม่ได้ใส่รูป ขนาดที่ส่งมาคือกรอบที่ลูกค้าพิมพ์' : '',
    brief === null ? '' : `ลูกค้ายังไม่มีแบบ ขอให้ทีมงานช่วยออกแบบ สิ่งที่อยากได้: ${brief}`,
    brief !== null && files > 0 ? `ไฟล์ที่แนบ ${n(files)} ไฟล์เป็นรูปตัวอย่างหรือข้อมูลประกอบการออกแบบ ไม่ใช่ไฟล์งานพร้อมพิมพ์` : '',
    // the box of step 5 asks for "a design or an example": without a picture from step 2 the files may be either
    brief === null && !cut && files > 0 ? `ไฟล์ที่แนบ ${n(files)} ไฟล์เป็นแบบหรือรูปตัวอย่างที่ลูกค้าอยากได้ ถามลูกค้าก่อนว่าใช้พิมพ์ได้เลยหรือไม่` : '',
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
