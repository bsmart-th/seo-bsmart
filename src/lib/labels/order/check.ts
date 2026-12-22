// What must be right before an order leaves the page: every step filled in, a design or a design request, and the
// customer's consent. Checked before the customer is sent to LINE's login page, so nobody logs in only to be told
// a field is missing. The trial page checks the same. The ERP checks everything again.
import { validEmail } from '../../pay/shared';
import { formatNumber as n, REASON_TEXT, type QuoteResult } from '../quote';
import { ORDER_LIMITS } from './config';

export interface Problem {
  message: string;
  /** Name of the form field to fix: the message is shown beside it (point.ts). Steps 3–4 are named in the message instead. */
  field?: string;
}

const MB = 1024 * 1024;

/** A Thai number of 9 or 10 digits, as the ERP reads it (+66 81… is 081…) */
export function thaiPhone(text: string): boolean {
  let digits = text.replace(/\D/g, '');
  if (digits.startsWith('66') && digits.length >= 10) digits = `0${digits.slice(2)}`;
  return /^0\d{8,9}$/.test(digits);
}

/** `files` = every file that would be sent, the design among them */
export function fileProblem(files: File[]): string {
  if (files.length > ORDER_LIMITS.files) return `แนบไฟล์ได้ไม่เกิน ${ORDER_LIMITS.files} ไฟล์ (นับรวมไฟล์แบบงาน)`;
  const big = files.find((file) => file.size > ORDER_LIMITS.fileBytes);
  if (big) return `ไฟล์ ${big.name} ใหญ่เกิน ${n(ORDER_LIMITS.fileBytes / MB)} MB ย่อไฟล์ หรือส่งไฟล์นี้ทาง LINE แทน`;
  const total = files.reduce((sum, file) => sum + file.size, 0);
  return total > ORDER_LIMITS.totalBytes ? `ไฟล์รวมกันใหญ่เกิน ${n(ORDER_LIMITS.totalBytes / MB)} MB เอาบางไฟล์ออก หรือส่งทาง LINE แทน` : '';
}

/**
 * The first thing that stops the order, in the order of the steps. null = ready to send.
 * `files` = every file that goes with the order; `hasDesign` = one of them is the customer's design (step 2).
 */
export function checkOrder(form: HTMLFormElement, result: QuoteResult, files: File[], hasDesign: boolean): Problem | null {
  const data = new FormData(form);
  const text = (name: string) => String(data.get(name) ?? '').trim();
  // the tick is on the page only while there is no design (design.ts); off the page it is left out of the form's data
  const asks = data.has('design');

  if (!hasDesign && !asks) return { message: 'ใส่แบบของคุณ หรือติ๊กว่าอยากให้ทีมงานช่วยออกแบบ', field: 'art' };
  if (asks && !text('brief')) return { message: 'พิมพ์บอกทีมงานว่าอยากได้ฉลากแบบไหน', field: 'brief' };
  if (asks && text('brief').length > ORDER_LIMITS.briefLength) return { message: `ข้อความยาวได้ไม่เกิน ${n(ORDER_LIMITS.briefLength)} ตัวอักษร`, field: 'brief' };
  const tooMuch = fileProblem(files);
  // said by the box that is on the page: the one for example pictures, or the design's
  if (tooMuch) return { message: tooMuch, field: asks ? 'files' : 'art' };
  if (!result.ok) {
    const reason =
      result.reason === 'incomplete' ? 'ใส่ขนาดและจำนวนฉลากให้ครบก่อน' : result.reason === 'picture' ? 'ยังไม่มีเส้นตัดจากรูป' : REASON_TEXT[result.reason];
    return { message: `ข้อ 3–4: ${reason}` };
  }
  if (!text('name')) return { message: 'กรอกชื่อผู้ติดต่อ', field: 'name' };
  if (text('name').length > ORDER_LIMITS.nameLength) return { message: `ชื่อผู้ติดต่อยาวได้ไม่เกิน ${ORDER_LIMITS.nameLength} ตัวอักษร`, field: 'name' };
  if (!thaiPhone(text('phone'))) return { message: 'กรอกเบอร์โทร 9–10 หลัก เช่น 081 234 5678', field: 'phone' };
  // the email box is on the page only when the site takes payments; an order that asks for a design is not paid here
  if (form.elements.namedItem('email') && !asks && !validEmail(text('email'))) return { message: 'กรอกอีเมลให้ถูกต้อง เช่น name@example.com', field: 'email' };
  if (!text('address')) return { message: 'กรอกที่อยู่จัดส่ง', field: 'address' };
  if (text('address').length > ORDER_LIMITS.addressLength) return { message: `ที่อยู่จัดส่งยาวได้ไม่เกิน ${ORDER_LIMITS.addressLength} ตัวอักษร`, field: 'address' };
  if (!data.has('consent')) return { message: 'ติ๊กยินยอมให้ใช้ข้อมูลติดต่อก่อนส่งคำสั่ง', field: 'consent' };
  return null;
}
