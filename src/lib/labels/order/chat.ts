// After a real order is in: takes the customer to the shop's LINE chat with a summary of the order ready to send.
// The sales team sees what was ordered without asking, and the two talk on in that chat. The request itself is in
// the ERP already (send.ts); the message only points at it, so its files do not travel here.
// The markup is LabelChat.astro. LINE's link works in LINE on a phone only: a desktop browser lands on LINE's home
// page. A computer is shown the shop's QR and a button that copies the summary instead (the styles there choose).
import { CUTS, SHAPES } from '../catalog';
import { formatNumber as n } from '../quote';
import type { OrderFacts } from './payload';

/** The customer's own words are cut to this in the message: a link has to stay short, and the ERP has them whole */
const BRIEF_LENGTH = 200;
/** How long "copied" stays on the page */
const COPIED_MS = 2500;

function sizeLine({ request }: OrderFacts): string {
  const shape = SHAPES.find((s) => s.id === request.shape)?.name ?? '';
  const size = request.shape === 'circle' ? `⌀ ${n(request.widthCm, 2)} ซม.` : `${n(request.widthCm, 2)} × ${n(request.heightCm, 2)} ซม.`;
  return `รูปทรง: ${shape} ${size}`;
}

function briefLine(brief: string): string {
  const oneLine = brief.trim().replace(/\s+/g, ' ');
  const letters = [...oneLine];
  return `อยากได้: ${letters.length > BRIEF_LENGTH ? `${letters.slice(0, BRIEF_LENGTH - 1).join('')}…` : oneLine}`;
}

/** What the customer sends to the shop's chat. `code` = the request number the ERP gave. */
export function chatMessage(code: string, facts: OrderFacts): string {
  const { request, quote, cutting, brief, paid } = facts;
  return [
    `สั่งฉลากจากหน้าเว็บ เลขที่ ${code}`,
    `วัสดุ: ${quote.material.name}`,
    sizeLine(facts),
    request.unit === 'sheet' ? `จำนวน: ${n(quote.sheets)} แผ่น (${n(quote.capacity)} ดวง)` : `จำนวน: ${n(request.quantity)} ดวง`,
    `การตัด: ${CUTS.find((c) => c.id === cutting)?.name ?? '-'}`,
    brief === null ? 'แบบงาน: ส่งไฟล์แบบมากับคำสั่งแล้ว' : 'แบบงาน: ยังไม่มีแบบ ขอให้ทีมงานช่วยออกแบบ',
    brief === null ? '' : briefLine(brief),
    paid === null ? '' : paid.test ? 'ชำระเงิน: ทดสอบระบบ ยังไม่ใช่เงินจริง' : `ชำระแล้ว: ${n(paid.amount, 2)} บาท ทางพร้อมเพย์`,
  ].filter(Boolean).join('\n');
}

/** Opens the chat with the shop's LINE Official Account, the message in the box ready to send. `lineId` has its "@". */
export const chatLink = (lineId: string, message: string) =>
  `https://line.me/R/oaMessage/${encodeURIComponent(lineId)}/?${encodeURIComponent(message)}`;

export interface Chat {
  /** Shows the way to the shop's chat for the order that has just been sent */
  show(code: string, facts: OrderFacts): void;
}

export function setUpChat(form: HTMLFormElement): Chat {
  const box = form.querySelector<HTMLElement>('[data-chat-box]');
  // the shop's settings have no LINE ID: the page says what it said before
  if (!box) return { show() {} };
  const part = (name: string) => box.querySelector<HTMLElement>(`[data-chat-${name}]`)!;
  const text = part('text') as HTMLTextAreaElement;
  let message = '';
  let copied = 0;

  part('copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(message);
      part('copied').hidden = false;
      window.clearTimeout(copied);
      copied = window.setTimeout(() => (part('copied').hidden = true), COPIED_MS);
    } catch {
      // the browser does not let the page copy: the summary is shown, selected, to be copied by hand
      text.hidden = false;
      text.select();
    }
  });

  return {
    show(code, facts) {
      const asks = facts.brief !== null;
      message = chatMessage(code, facts);
      text.value = message;
      part('lead-ask').hidden = !asks;
      part('lead-talk').hidden = asks;
      part('code').textContent = code;
      // a customer without a design talks to the team next: for them this is the button of the page
      const link = part('link') as HTMLAnchorElement;
      link.href = chatLink(box.dataset.lineId!, message);
      link.classList.toggle('btn-solid', asks);
      link.classList.toggle('btn-outline', !asks);
      box.hidden = false;
    },
  };
}
