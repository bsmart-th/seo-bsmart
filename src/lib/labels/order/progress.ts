// How far a customer's request has come, in the words the customer reads on the "my requests" page.
// The ERP's request has three states of its own (received, quoted, closed). An ERP that also sends `progress`
// says how far the order behind the request is: confirmed, in production, produced.
// The ERP keeps no record of a parcel leaving the shop, so there is no "on its way" stage.
import type { PortalRequest } from './erp';

export type Stage = 'RECEIVED' | 'QUOTED' | 'CONFIRMED' | 'PRODUCING' | 'PRODUCED' | 'CLOSED' | 'CANCELLED';

/** The stages an order passes through, in order. A request that was closed or cancelled is on none of them. */
export const TRACK: Stage[] = ['RECEIVED', 'QUOTED', 'CONFIRMED', 'PRODUCING', 'PRODUCED'];

export const STAGE_NAME: Record<Stage, string> = {
  RECEIVED: 'รับคำขอแล้ว',
  QUOTED: 'เสนอราคาแล้ว',
  CONFIRMED: 'ยืนยันคำสั่งแล้ว',
  PRODUCING: 'กำลังผลิต',
  PRODUCED: 'ผลิตเสร็จแล้ว',
  CLOSED: 'ปิดคำขอแล้ว',
  CANCELLED: 'ยกเลิกแล้ว',
};

/** What the stage means for the customer, and what happens next */
export const STAGE_NOTE: Record<Stage, string> = {
  RECEIVED: 'ทีมงานได้รับคำขอแล้ว จะตรวจไฟล์และติดต่อกลับเพื่อยืนยันแบบและราคา',
  QUOTED: 'ทีมงานออกใบเสนอราคาแล้ว และจะติดต่อคุณเพื่อยืนยันคำสั่ง',
  CONFIRMED: 'ยืนยันคำสั่งแล้ว งานกำลังรอเข้าผลิต',
  PRODUCING: 'งานของคุณอยู่ระหว่างผลิต',
  PRODUCED: 'ผลิตเสร็จแล้ว ทีมงานจะติดต่อเรื่องการรับหรือจัดส่งสินค้า',
  CLOSED: 'คำขอนี้ปิดแล้ว ถ้ายังต้องการสั่ง ติดต่อทีมงานหรือสั่งใหม่ได้เลย',
  CANCELLED: 'คำสั่งนี้ถูกยกเลิก ถ้ามีข้อสงสัย ติดต่อทีมงานได้เลย',
};

const STAGES = new Set<string>(Object.keys(STAGE_NAME));
const FROM_STATUS: Record<PortalRequest['status'], Stage> = { NEW: 'RECEIVED', QUOTED: 'QUOTED', CLOSED: 'CLOSED' };

export interface Progress {
  stage: Stage;
  /**
   * True when the ERP told how far the order is. Without it only the request's own state is known: nothing can
   * be said about production, so the page must not draw the stages after the quotation as "not yet".
   */
  tracked: boolean;
}

export function progressOf(request: PortalRequest): Progress {
  const stage = request.progress?.stage;
  if (stage && STAGES.has(stage)) return { stage: stage as Stage, tracked: true };
  return { stage: FROM_STATUS[request.status] ?? 'RECEIVED', tracked: false };
}

/** Where the stage stands on the track: 0 = first. -1 = the request left the track (closed or cancelled). */
export const trackIndex = (stage: Stage): number => TRACK.indexOf(stage);
