// Draws one sheet with its labels as an SVG string, for the order summary.
import type { LabelShape, Sheet } from './catalog';
import { cmToU, mmToU, type SheetLayout } from './layout';

/** Above this many labels the sheet is drawn as filled areas; thousands of tiny shapes are slow and unreadable. */
const MAX_DRAWN = 1500;

export function sheetSvg(sheet: Sheet, layout: SheetLayout, shape: LabelShape): string {
  const W = cmToU(sheet.widthCm);
  const H = cmToU(sheet.lengthCm);
  const margin = mmToU(sheet.marginMm);
  const gap = mmToU(sheet.gapMm);
  const detailed = layout.count <= MAX_DRAWN;
  const pieces: string[] = [];

  for (const b of layout.blocks) {
    const px = b.px ?? b.w + gap;
    const py = b.py ?? b.h + gap;
    if (!detailed) {
      const width = (b.cols - 1) * px + b.w;
      const height = (b.rows - 1) * py + b.h;
      pieces.push(`<rect x="${margin + b.x}" y="${margin + b.y}" width="${width}" height="${height}" opacity=".55"/>`);
      continue;
    }
    for (let r = 0; r < b.rows; r++) {
      for (let c = 0; c < b.cols; c++) {
        const x = margin + b.x + c * px;
        const y = margin + b.y + r * py;
        pieces.push(
          shape === 'circle'
            ? `<circle cx="${x + b.w / 2}" cy="${y + b.h / 2}" r="${b.w / 2}"/>`
            : `<rect x="${x}" y="${y}" width="${b.w}" height="${b.h}"${shape === 'free' ? ` rx="${Math.min(b.w, b.h) * 0.32}"` : ''}/>`,
        );
      }
    }
  }

  return (
    `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="ภาพการวางฉลากบนวัสดุ 1 แผ่น">` +
    `<rect width="${W}" height="${H}" fill="#fff"/>` +
    `<g fill="#F6921E" stroke="#A55700" stroke-width="1" vector-effect="non-scaling-stroke">${pieces.join('')}</g>` +
    `</svg>`
  );
}
