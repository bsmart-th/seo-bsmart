// Draws one sheet with its labels as an SVG string, for the order summary.
import type { Finish, LabelShape, Sheet } from './catalog';
import { finishLook, type FinishLook } from './finish';
import { cmToU, mmToU, type Block, type SheetLayout } from './layout';
import type { Point } from './outline/boundary';
import { OUTLINE_CIRCLE_TOLERANCE_CM, smoothOutlinePath } from './outline/curve';
import type { PieceArt } from './picture';

/** Above this many labels the sheet is drawn as filled areas; thousands of tiny shapes are slow and unreadable. */
const MAX_DRAWN = 1500;
/** Above this many labels the small drawing leaves the customer's picture out of the labels: each is only a few pixels wide */
const MAX_WITH_ART = 400;

/** The print, where the customer's own picture is not shown */
const INK = '#F6921E';
/** On brown paper the print darkens the paper under it */
const SOAK = 'style="mix-blend-mode:multiply"';

/** A label cut along the customer's picture: its cut line (cm) and the picture to show inside it */
export interface PieceDrawing {
  outline: Point[];
  art: PieceArt;
}

export interface SheetDrawing {
  sheet: Sheet;
  layout: SheetLayout;
  shape: LabelShape;
  /** The material's look: a plain white sheet, or brown paper for kraft */
  finish: Finish;
  /** Given when the labels follow the customer's picture (layout.placements) */
  piece?: PieceDrawing;
  /** The customer's picture (an address for <image>), shown whole inside every rectangle or circle, never stretched */
  art?: string;
  /** The drawing opened full size: the picture is shown in every piece, and its ids differ from the small drawing's */
  large?: boolean;
}

/** The piece drawn once, to be repeated with <use>: the picture cut to the line, then the line itself */
function pieceDef(piece: PieceDrawing, withArt: boolean, id: string, look: FinishLook): string {
  // cm → 0.1 mm
  const path = smoothOutlinePath(piece.outline, 100, 0, 0, OUTLINE_CIRCLE_TOLERANCE_CM);
  const line = `stroke="${look.line}" stroke-width=".6" vector-effect="non-scaling-stroke"`;
  if (!withArt) return `<path id="${id}" d="${path}" fill="${INK}" ${line} ${look.soaksIn ? SOAK : ''}/>`;
  const { art } = piece;
  const box = `x="${art.xCm * 100}" y="${art.yCm * 100}" width="${art.widthCm * 100}" height="${art.heightCm * 100}"`;
  return (
    `<clipPath id="${id}-cut"><path d="${path}"/></clipPath>` +
    `<g id="${id}">` +
    `<image href="${art.url}" ${box} preserveAspectRatio="none" clip-path="url(#${id}-cut)" ${look.soaksIn ? SOAK : ''}/>` +
    `<path d="${path}" fill="none" ${line}/></g>`
  );
}

/** A rectangle or circle with the customer's picture inside, drawn once and repeated with <use> */
function artDef(b: Block, circle: boolean, url: string, id: string, look: FinishLook): string {
  // the picture is drawn upright in the size as typed, then turned with the label
  const [w, h] = b.rotated ? [b.h, b.w] : [b.w, b.h];
  const edge = circle ? `<circle cx="${w / 2}" cy="${h / 2}" r="${w / 2}"` : `<rect width="${w}" height="${h}"`;
  return (
    `<clipPath id="${id}-cut">${edge}/></clipPath>` +
    `<g id="${id}"><g${b.rotated ? ` transform="translate(${b.w} 0) rotate(90)"` : ''}>` +
    `<image href="${url}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet" clip-path="url(#${id}-cut)" ${look.soaksIn ? SOAK : ''}/>` +
    `${edge} fill="none" stroke="${look.line}" stroke-width=".6" vector-effect="non-scaling-stroke"/></g></g>`
  );
}

export function sheetSvg({ sheet, layout, shape, finish, piece, art, large = false }: SheetDrawing): string {
  const W = cmToU(sheet.widthCm);
  const H = cmToU(sheet.lengthCm);
  const margin = mmToU(sheet.marginMm);
  const gap = mmToU(sheet.gapMm);
  const detailed = layout.count <= MAX_DRAWN;
  const id = (name: string) => (large ? `${name}-large` : name);
  const look = finishLook(finish, W, H, id);
  /** labels that show the customer's picture, placed one by one */
  const placed: string[] = [];
  const withArt = large || layout.count <= MAX_WITH_ART;
  /** the label with the customer's picture inside: drawn once for each size and direction on the sheet */
  const artIds = new Map<string, string>();
  /** plain shapes in the colour of the print */
  const plain: string[] = [];
  let defs = look.defs;

  if (layout.placements && piece) {
    if (detailed) {
      defs += pieceDef(piece, withArt, id('label-piece'), look);
      for (const p of layout.placements) {
        placed.push(`<use href="#${id('label-piece')}" transform="translate(${margin + p.x} ${margin + p.y}) rotate(${p.rotation})"/>`);
      }
    } else {
      plain.push(`<rect x="${margin}" y="${margin}" width="${W - 2 * margin}" height="${H - 2 * margin}" opacity=".55"/>`);
    }
  }

  layout.blocks.forEach((b, i) => {
    const px = b.px ?? b.w + gap;
    const py = b.py ?? b.h + gap;
    if (!detailed) {
      const width = (b.cols - 1) * px + b.w;
      const height = (b.rows - 1) * py + b.h;
      plain.push(`<rect x="${margin + b.x}" y="${margin + b.y}" width="${width}" height="${height}" opacity=".55"/>`);
      return;
    }
    let artId = '';
    if (art && withArt && shape !== 'free') {
      // the two blocks of staggered circles hold the same label
      const key = `${b.w}x${b.h}${b.rotated ? 'r' : ''}`;
      artId = artIds.get(key) ?? '';
      if (!artId) {
        artId = id(`label-art-${i}`);
        artIds.set(key, artId);
        defs += artDef(b, shape === 'circle', art, artId, look);
      }
    }
    for (let r = 0; r < b.rows; r++) {
      for (let c = 0; c < b.cols; c++) {
        const x = margin + b.x + c * px;
        const y = margin + b.y + r * py;
        if (artId) {
          placed.push(`<use href="#${artId}" x="${x}" y="${y}"/>`);
          continue;
        }
        plain.push(
          shape === 'circle'
            ? `<circle cx="${x + b.w / 2}" cy="${y + b.h / 2}" r="${b.w / 2}"/>`
            : `<rect x="${x}" y="${y}" width="${b.w}" height="${b.h}"${shape === 'free' ? ` rx="${Math.min(b.w, b.h) * 0.32}"` : ''}/>`,
        );
      }
    }
  });

  return (
    `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="ภาพการวางฉลากบนวัสดุ 1 แผ่น">` +
    `<defs>${defs}</defs>` +
    look.ground +
    placed.join('') +
    `<g fill="${INK}" stroke="${look.line}" stroke-width="1" ${look.soaksIn ? SOAK : ''}>${plain.join('')}</g>` +
    `</svg>`
  );
}
