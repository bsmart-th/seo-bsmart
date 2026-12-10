// What must be right before an order leaves the page. Checked before the customer is sent to LINE's login page,
// so nobody logs in only to be told a field is missing. The ERP checks everything again.
import { formatNumber as n, REASON_TEXT, type QuoteResult } from '../quote';
import { ORDER_LIMITS } from './config';

export interface Problem {
  message: string;
  /** Name of the contact field to put the cursor in. The other steps are far from the button and are named in the message. */
  field?: string;
}

const MB = 1024 * 1024;

/** A Thai number of 9 or 10 digits, as the ERP reads it (+66 81… is 081…) */
export function thaiPhone(text: string): boolean {
  let digits = text.replace(/\D/g, '');
  if (digits.startsWith('66') && digits.length >= 10) digits = `0${digits.slice(2)}`;
  return /^0\d{8,9}$/.test(digits);
}

/** `files` = every file that would be sent, the picture of step 2 among them */
export function fileProblem(files: File[]): string {
  if (files.length > ORDER_LIMITS.files) return `แนบไฟล์ได้ไม่เกิน ${ORDER_LIMITS.files} ไฟล์ (นับรวมรูปจากข้อ 2)`;
  const big = files.find((file) => file.size > ORDER_LIMITS.fileBytes);
  if (big) return `ไฟล์ ${big.name} ใหญ่เกิน ${n(ORDER_LIMITS.fileBytes / MB)} MB ย่อไฟล์ หรือส่งไฟล์นี้ทาง LINE แทน`;
  const total = files.reduce((sum, file) => sum + file.size, 0);
  return total > ORDER_LIMITS.totalBytes ? `ไฟล์รวมกันใหญ่เกิน ${n(ORDER_LIMITS.totalBytes / MB)} MB เอาบางไฟล์ออก หรือส่งทาง LINE แทน` : '';
}

export function checkOrder(form: HTMLFormElement, result: QuoteResult, files: File[]): Problem | null {
  const data = new FormData(form);
  const text = (name: string) => String(data.get(name) ?? '').trim();

  if (!result.ok) {
    const reason =
      result.reason === 'incomplete' ? 'ใส่ขนาดและจำนวนฉลากให้ครบก่อน' : result.reason === 'picture' ? 'ยังไม่มีเส้นตัดจากรูป' : REASON_TEXT[result.reason];
    return { message: `ข้อ 2–3: ${reason}` };
  }
  const tooMuch = fileProblem(files);
  if (tooMuch) return { message: `ข้อ 5: ${tooMuch}` };
  if (files.length === 0 && !data.has('design')) return { message: 'ข้อ 5: แนบไฟล์งาน หรือติ๊กว่าอยากให้ทีมงานช่วยออกแบบ' };
  if (!text('name')) return { message: 'กรอกชื่อผู้ติดต่อ', field: 'name' };
  if (text('name').length > ORDER_LIMITS.nameLength) return { message: `ชื่อผู้ติดต่อยาวได้ไม่เกิน ${ORDER_LIMITS.nameLength} ตัวอักษร`, field: 'name' };
  if (!thaiPhone(text('phone'))) return { message: 'กรอกเบอร์โทร 9–10 หลัก เช่น 081 234 5678', field: 'phone' };
  if (!text('address')) return { message: 'กรอกที่อยู่จัดส่ง', field: 'address' };
  if (text('address').length > ORDER_LIMITS.addressLength) return { message: `ที่อยู่จัดส่งยาวได้ไม่เกิน ${ORDER_LIMITS.addressLength} ตัวอักษร`, field: 'address' };
  if (!data.has('consent')) return { message: 'ติ๊กยินยอมให้ใช้ข้อมูลติดต่อก่อนส่งคำสั่ง', field: 'consent' };
  return null;
}
