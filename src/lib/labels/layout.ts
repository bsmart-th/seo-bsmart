// How many labels fit on one sheet. A port of the ERP's material calculator
// (bsmart-erp: apps/backend/src/modules/costing/layout.ts), limited to what labels need:
// every piece faces the same way, and circles may be staggered.
//
// All lengths are whole numbers of 0.1 mm. Working in decimals goes wrong: 3.3 / 1.1 gives
// 2.9999…, which rounds down to 2 pieces. The area passed in has the sheet margin taken off
// already, and the gap is only between pieces, never at the edge.

export const cmToU = (cm: number): number => Math.round(cm * 100);
export const mmToU = (mm: number): number => Math.round(mm * 10);

/** A grid of pieces. Position and size are in 0.1 mm from the top-left of the usable area. */
export interface Block {
  x: number;
  y: number;
  cols: number;
  rows: number;
  w: number;
  h: number;
  /** The pieces are turned 90° from the size as typed */
  rotated?: boolean;
  /** Distance from one piece to the next. Not set = piece + gap. Staggered circles set these. */
  px?: number;
  py?: number;
}

/** One piece cut along the customer's picture: draw its outline with translate(x, y) rotate(rotation). In 0.1 mm. */
export interface Placement {
  x: number;
  y: number;
  rotation: 0 | 90;
}

export interface SheetLayout {
  count: number;
  blocks: Block[];
  staggered: boolean;
  /** Set when the pieces follow the outline of the customer's picture (nest.ts); `blocks` is then empty */
  placements?: Placement[];
  /** The pieces sit closer than their boxes would allow, each fitting into the hollows of the next */
  nested?: boolean;
}

/** How many pieces of length p, spaced g apart, fit in a length L */
function fitCount(L: number, p: number, g: number): number {
  if (p <= 0 || L < p) return 0;
  return Math.floor((L + g) / (p + g));
}

/** Rectangles on a W × H sheet: the size as typed, or turned 90°, whichever gives more. */
export function rectOnSheet(W: number, H: number, w: number, h: number, g: number): SheetLayout {
  let best: SheetLayout = { count: 0, blocks: [], staggered: false };
  const sizes = w === h ? [[w, h]] : [[w, h], [h, w]];
  sizes.forEach(([a, b], turn) => {
    const cols = fitCount(W, a, g);
    const rows = fitCount(H, b, g);
    if (cols * rows > best.count) {
      best = { count: cols * rows, blocks: [{ x: 0, y: 0, cols, rows, w: a, h: b, rotated: turn === 1 }], staggered: false };
    }
  });
  return best;
}

/** One staggered pattern: even rows start at 0, odd rows at `off`; pieces are hx apart, rows vy apart. */
interface Stagger {
  hx: number;
  off: number;
  vy: number;
  nA: number;
  nB: number;
}

function rowCount(U: number, start: number, hx: number, d: number): number {
  return U >= start + d ? Math.floor((U - start - d) / hx) + 1 : 0;
}

/** Smallest whole number whose square is at least n, without trusting the decimals of sqrt */
function ceilSqrt(n: number): number {
  let k = Math.ceil(Math.sqrt(n));
  while (k > 0 && (k - 1) * (k - 1) >= n) k--;
  while (k * k < n) k++;
  return k;
}

function staggers(U: number, d: number, g: number): Stagger[] {
  const s = d + g;
  const halfDown = Math.floor(s / 2);
  const halfUp = Math.ceil(s / 2);
  const rowA = ceilSqrt(s * s - halfDown * halfDown);
  const colB = ceilSqrt(s * s - halfUp * halfUp);
  return [
    { hx: s, off: halfDown, vy: rowA },
    { hx: 2 * colB, off: colB, vy: halfUp },
  ]
    .map((v) => ({ ...v, nA: rowCount(U, 0, v.hx, d), nB: rowCount(U, v.off, v.hx, d) }))
    .filter((v) => v.nA > 0 && v.nB > 0);
}

function staggerBlocks(v: Stagger, R: number, d: number): Block[] {
  const base = { w: d, h: d, px: v.hx, py: 2 * v.vy };
  return [
    { ...base, x: 0, y: 0, cols: v.nA, rows: Math.ceil(R / 2) },
    { ...base, x: v.off, y: v.vy, cols: v.nB, rows: Math.floor(R / 2) },
  ].filter((b) => b.cols > 0 && b.rows > 0);
}

const transpose = (b: Block): Block => ({ x: b.y, y: b.x, cols: b.rows, rows: b.cols, w: b.h, h: b.w, px: b.py, py: b.px });

/** Circles of diameter d: a plain grid, or staggered rows along either side of the sheet. A tie keeps the grid. */
export function circleOnSheet(W: number, H: number, d: number, g: number): SheetLayout {
  let best = rectOnSheet(W, H, d, d, g);
  for (const swap of [false, true]) {
    const [across, along] = swap ? [H, W] : [W, H];
    for (const v of staggers(across, d, g)) {
      const R = along >= d ? Math.floor((along - d) / v.vy) + 1 : 0;
      if (R < 2) continue;
      const count = Math.ceil(R / 2) * v.nA + Math.floor(R / 2) * v.nB;
      if (count > best.count) {
        const blocks = staggerBlocks(v, R, d);
        best = { count, blocks: swap ? blocks.map(transpose) : blocks, staggered: true };
      }
    }
  }
  return best;
}
