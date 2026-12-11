// One request on the "my requests" page, filled into a copy of the card in LabelRequests.astro.
// Everything from the ERP goes in as text, never as markup.
import { formatNumber as n } from '../quote';
import type { PortalRequest } from './erp';
import { progressOf, STAGE_NAME, STAGE_NOTE, TRACK, trackIndex } from './progress';

const SHAPE_NAME = { RECT: 'สี่เหลี่ยม', CIRCLE: 'วงกลม', FREE: 'ตามรูปงาน' } as const;

/** "PP ขาวเงา · 5 × 5 ซม. สี่เหลี่ยม · 100 ดวง" */
function whatOf(label: NonNullable<PortalRequest['label']>): string {
  const size =
    label.shape === 'CIRCLE'
      ? `วงกลม ${n(label.widthCm, 2)} ซม.`
      : `${n(label.widthCm, 2)} × ${n(label.heightCm, 2)} ซม. ${SHAPE_NAME[label.shape] ?? ''}`.trim();
  return [label.optionName, size, `${n(label.quantity)} ดวง`].join(' · ');
}

/** "แผ่นละ 35 ดวง ใช้ 3 แผ่น · ไฟล์แนบ 2 ไฟล์" */
function sheetsOf({ label, fileCount }: PortalRequest): string {
  const sheets = label?.piecesPerSheet != null && label.sheetsTotal != null ? `แผ่นละ ${n(label.piecesPerSheet)} ดวง ใช้ ${n(label.sheetsTotal)} แผ่น` : '';
  return [sheets, fileCount > 0 ? `ไฟล์แนบ ${n(fileCount)} ไฟล์` : ''].filter(Boolean).join(' · ');
}

/** "10 ธ.ค. 2569 14:05" */
function whenOf(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const day = date.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
  return `${day} ${date.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })}`;
}

export function requestCard(template: HTMLTemplateElement, request: PortalRequest): HTMLElement {
  const card = (template.content.firstElementChild as HTMLElement).cloneNode(true) as HTMLElement;
  const part = (name: string) => card.querySelector<HTMLElement>(`[data-card-${name}]`)!;
  const text = (name: string, value: string) => {
    part(name).textContent = value;
    part(name).hidden = !value;
  };
  const { stage, tracked } = progressOf(request);
  const at = trackIndex(stage);

  text('code', request.code);
  text('date', whenOf(request.createdAt));
  (part('date') as HTMLTimeElement).dateTime = request.createdAt;
  text('what', request.label ? whatOf(request.label) : '');
  text('sheets', sheetsOf(request));
  text('stage', STAGE_NAME[stage]);
  text('note', STAGE_NOTE[stage]);
  card.dataset.stage = stage;

  // the steps are drawn only when the ERP tells how far the order is, and only for an order still under way
  const track = part('track');
  track.hidden = !tracked || at < 0;
  if (!track.hidden) {
    track.replaceChildren(
      ...TRACK.map((step, i) => {
        const item = document.createElement('li');
        item.textContent = STAGE_NAME[step];
        item.className = i < at ? 'done' : i === at ? 'now' : 'todo';
        if (i === at) item.setAttribute('aria-current', 'step');
        return item;
      }),
    );
  }
  return card;
}
