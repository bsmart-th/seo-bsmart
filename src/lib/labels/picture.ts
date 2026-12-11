// The cut line of a label cut along the artwork, in step 3 of the label order (LabelShape.astro).
// The customer's design (a picture from step 2, design.ts) is read in the browser: its cut line is found
// (outline/trace.ts) and the real outline is laid out on the sheet (nest.ts), as the ERP's material calculator does.
import { LIMITS } from './catalog';
import type { SheetLayout } from './layout';
import { nestOnSheet, prepareNest, type NestPiece } from './nest';
import type { Point } from './outline/boundary';
import type { ReadPicture } from './outline/read';
import { traceImage, type TraceError, type TraceResult } from './outline/trace';
import { formatNumber as n, parseNumber, type SheetArea } from './quote';

/** The widest margin between the artwork and the cut line (mm), as in the ERP */
const OFFSET_MAX_MM = 100;

/** Where the whole picture sits inside one piece (cm from the corner of the piece) */
export interface PieceArt {
  url: string;
  xCm: number;
  yCm: number;
  widthCm: number;
  heightCm: number;
}

/** A label cut along the customer's picture */
export interface PictureCut {
  /** The cut line (cm) */
  outline: Point[];
  /** Size of the cut piece (cm) */
  widthCm: number;
  heightCm: number;
  art: PieceArt;
  /** Lays the piece out by its real outline */
  layoutFor(area: SheetArea): SheetLayout;
}

export interface Cutter {
  /**
   * Call on every change of the form. `active` = the shape is "cut along the artwork"; `picture` = the design as a
   * picture, or null; widthCm = the real width of the artwork as typed. Shows the cut line on the picture and
   * returns it. null = no picture, or no cut line yet (the step says why).
   */
  update(active: boolean, picture: ReadPicture | null, widthCm: number): PictureCut | null;
}

const TRACE_PROBLEM: Record<TraceError['error'], string> = {
  EMPTY: 'ไม่พบลายในรูป ลองเลื่อนตัวแยกพื้นหลังไปทางซ้าย',
  OFFSET: 'เว้นขอบรอบลายมากเกินไปเมื่อเทียบกับขนาดลาย ตรวจกว้างจริงของลายและระยะเว้นขอบอีกครั้ง',
  COMPLEX: 'ลายละเอียดเกินไป ระบบหาเส้นตัดให้ไม่ได้ ลองเพิ่มระยะเว้นขอบรอบลาย หรือเลือกรูปทรงสี่เหลี่ยมแทน',
};

/** What the customer should know about the cut line that was found */
function notesFor(trace: TraceResult): string[] {
  const notes: string[] = [];
  if (trace.circle) notes.push(`รูปนี้เกือบกลม ระบบใช้เส้นตัดเป็นวงกลม ⌀ ${n(trace.widthCm, 2)} ซม.`);
  if (trace.parts > 1) {
    notes.push(
      trace.merged
        ? `ลายมี ${trace.parts} ส่วนแยกกัน เส้นตัดเชื่อมรวมเป็นชิ้นเดียวให้แล้ว`
        : `ลายมี ${trace.parts} ส่วนอยู่ห่างกันมาก ระบบคิดเฉพาะส่วนที่ใหญ่ที่สุด ถ้าเป็นชิ้นเดียวกันให้เพิ่มระยะเว้นขอบรอบลาย`,
    );
  }
  if (trace.full) notes.push('ลายเต็มเกือบทั้งรูป ระบบอาจแยกพื้นหลังไม่ได้ ถ้าเป็นงานสี่เหลี่ยมให้เลือกรูปทรงสี่เหลี่ยม หรือใช้รูปพื้นโปร่งใสหรือพื้นสีเรียบ');
  return notes;
}

export function setUpCut(step: HTMLElement): Cutter {
  const part = (name: string) => step.querySelector<HTMLElement>(`[data-picture-${name}]`)!;
  const offsetBox = step.querySelector<HTMLInputElement>('[name="o"]')!;
  const thresholdBox = step.querySelector<HTMLInputElement>('[name="t"]')!;

  /** The last cut line worked out, and what it was worked out from */
  let last: { key: string; cut: PictureCut | null } | null = null;
  const pieces = new WeakMap<Point[], Map<number, NestPiece>>();

  /** The picture with its cut line drawn over it */
  const draw = (picture: ReadPicture, trace: TraceResult | null) => {
    const { width, height } = picture.data;
    const pad = trace?.padPx ?? 0;
    const line = trace ? `<path class="halo" d="${trace.pathPx}"/><path class="cut" d="${trace.pathPx}"/>` : '';
    part('view').innerHTML =
      `<svg viewBox="${-pad} ${-pad} ${width + 2 * pad} ${height + 2 * pad}" role="img" aria-label="แบบของคุณพร้อมเส้นตัด">` +
      `<image href="${picture.url}" width="${width}" height="${height}"/>${line}</svg>`;
  };

  const say = (size: string, notes: string[], problem = '') => {
    part('size').textContent = size;
    part('notes').replaceChildren(
      ...notes.map((note) => {
        const item = document.createElement('li');
        item.textContent = note;
        return item;
      }),
    );
    part('problem').hidden = !problem;
    part('problem').textContent = problem;
  };

  const layoutFor = (outline: Point[]) => (area: SheetArea) => {
    // the piece is made ready once for each outline and gap, then reused for every quantity typed
    const byGap = pieces.get(outline) ?? new Map<number, NestPiece>();
    pieces.set(outline, byGap);
    const piece = byGap.get(area.gap) ?? prepareNest(outline.map(([x, y]) => [Math.round(x * 100), Math.round(y * 100)]), area.gap);
    byGap.set(area.gap, piece);
    return nestOnSheet(piece, area.W, area.H);
  };

  const work = (picture: ReadPicture, widthCm: number): PictureCut | null => {
    const offsetMm = offsetBox.value.trim() ? parseNumber(offsetBox.value) : 0;
    if (Number.isNaN(offsetMm) || offsetMm > OFFSET_MAX_MM) {
      draw(picture, null);
      say('', [], `เว้นขอบรอบลายต้องเป็นตัวเลข 0 – ${OFFSET_MAX_MM} มม.`);
      return null;
    }
    if (Number.isNaN(widthCm) || widthCm < LIMITS.sizeMinCm) {
      draw(picture, null);
      say('ใส่กว้างจริงของลาย แล้วเส้นตัดจะขึ้น', []);
      return null;
    }
    const trace = traceImage(picture.data, { threshold: Number(thresholdBox.value), widthCm, offsetMm });
    // a picture with transparent parts needs no help to find its background
    part('threshold').hidden = !('error' in trace) && trace.usedAlpha;
    if ('error' in trace) {
      draw(picture, null);
      say('', [], TRACE_PROBLEM[trace.error]);
      return null;
    }
    draw(picture, trace);
    say(`ขนาดที่ตัด ${n(trace.widthCm, 2)} × ${n(trace.heightCm, 2)} ซม.`, notesFor(trace));
    return {
      outline: trace.outline,
      widthCm: trace.widthCm,
      heightCm: trace.heightCm,
      art: { url: picture.url, ...trace.imageBox },
      layoutFor: layoutFor(trace.outline),
    };
  };

  return {
    update(active, picture, widthCm) {
      const shown = active && picture !== null;
      part('box').hidden = !active;
      part('none').hidden = shown;
      part('chosen').hidden = !shown;
      part('tune').hidden = !shown;
      part('offset').hidden = !shown;
      if (!shown) return null;
      // the picture's address is new for every picture chosen
      const key = [picture.url, widthCm, offsetBox.value.trim(), thresholdBox.value].join('|');
      if (last?.key !== key) last = { key, cut: work(picture, widthCm) };
      return last.cut;
    },
  };
}
