// Lays out labels cut along the customer's picture by their real outline, not by the box round it.
// A port of the ERP's free-shape.ts (bsmart-erp: apps/backend/src/modules/costing), limited to what labels need:
// sheets only, and every piece faces the same way. All lengths are whole numbers of 0.1 mm, as in layout.ts.
//
// The outline becomes a grid of cells (about 128 along its longer side). The tightest repeating pattern is then
// searched for the piece as it is and turned 90°: each row may be shifted sideways, so a piece fits into the hollows
// of its neighbours. The plain grid of boxes is tried too, and whichever puts more pieces on the sheet wins.
// A tie keeps the plain grid, which is easier to cut.
//
// Always on the safe side: a cell the outline only touches counts as part of the piece, and the gap is grown by a
// little more than a cell's diagonal. The count is what really fits or slightly fewer, never more.
import { cmToU, rectOnSheet, type Block, type Placement, type SheetLayout } from './layout';
import { squaredDistance } from './outline/distance';

/** A point of the outline, with the corner of the outline's box at (0, 0) */
export type Pt = [number, number];

type Turn = 0 | 90;

/** Cells along the longer side of the outline: fine enough (about 1%) and quick to work out */
const MAX_CELLS = 128;
/** The piece with its gap on both sides spans at most this many cells, so a huge gap round a tiny piece stays quick */
const MAX_SPAN_CELLS = 256;
/** At most this many pieces are handed back for drawing */
const MAX_PLACEMENTS = 3000;
/** Tightest patterns kept for each direction. On a small sheet the tightest is not always the one that fits most. */
const KEEP = 2;

/** The piece as a grid: 1 = part of the piece, nx cells to a row */
interface Mask {
  nx: number;
  ny: number;
  bits: Uint8Array;
}

/** A run of filled cells in one row, from s to e */
type Run = [number, number];

function runsOf(m: Mask): Run[][] {
  const out: Run[][] = [];
  for (let j = 0; j < m.ny; j++) {
    const row: Run[] = [];
    let s = -1;
    for (let i = 0; i <= m.nx; i++) {
      const on = i < m.nx && m.bits[j * m.nx + i] === 1;
      if (on && s < 0) s = i;
      if (!on && s >= 0) {
        row.push([s, i - 1]);
        s = -1;
      }
    }
    out.push(row);
  }
  return out;
}

/**
 * The outline as a grid of cells c wide. Inside: the centre of the cell lies in the outline (even–odd).
 * Edge: every cell the outline passes through, walking it an eighth of a cell at a time.
 */
function rasterize(poly: Pt[], c: number, nx: number, ny: number): Mask {
  const bits = new Uint8Array(nx * ny);
  const n = poly.length;
  for (let j = 0; j < ny; j++) {
    const yc = (j + 0.5) * c;
    const xs: number[] = [];
    for (let k = 0; k < n; k++) {
      const [x1, y1] = poly[k];
      const [x2, y2] = poly[(k + 1) % n];
      if ((y1 <= yc && yc < y2) || (y2 <= yc && yc < y1)) {
        xs.push(x1 + ((yc - y1) * (x2 - x1)) / (y2 - y1));
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const from = Math.max(0, Math.ceil(xs[k] / c - 0.5));
      const to = Math.min(nx - 1, Math.floor(xs[k + 1] / c - 0.5));
      for (let i = from; i <= to; i++) bits[j * nx + i] = 1;
    }
  }
  for (let k = 0; k < n; k++) {
    const [x1, y1] = poly[k];
    const [x2, y2] = poly[(k + 1) % n];
    const steps = Math.max(1, Math.ceil((Math.hypot(x2 - x1, y2 - y1) * 8) / c));
    for (let s = 0; s <= steps; s++) {
      const x = x1 + ((x2 - x1) * s) / steps;
      const y = y1 + ((y2 - y1) * s) / steps;
      const i = Math.min(nx - 1, Math.max(0, Math.floor(x / c)));
      const jj = Math.min(ny - 1, Math.max(0, Math.floor(y / c)));
      bits[jj * nx + i] = 1;
    }
  }
  return { nx, ny, bits };
}

/** The grid turned 90° clockwise: cell (i, j) goes to (ny - 1 - j, i) */
function quarterTurn(m: Mask): Mask {
  const nx = m.ny;
  const ny = m.nx;
  const bits = new Uint8Array(nx * ny);
  for (let j = 0; j < m.ny; j++) {
    for (let i = 0; i < m.nx; i++) {
      if (m.bits[j * m.nx + i]) bits[i * nx + (m.ny - 1 - j)] = 1;
    }
  }
  return { nx, ny, bits };
}

/** The piece grown by r cells. The grid gains `pad` cells on every side, so its corner is at (−pad, −pad) of the piece. */
type Dilated = Mask & { pad: number };

function dilate(m: Mask, r: number): Dilated {
  const pad = Math.ceil(r);
  if (pad === 0) return { ...m, pad: 0 };
  const nx = m.nx + 2 * pad;
  const ny = m.ny + 2 * pad;
  const src = new Uint8Array(nx * ny);
  for (let j = 0; j < m.ny; j++) {
    for (let i = 0; i < m.nx; i++) {
      if (m.bits[j * m.nx + i]) src[(j + pad) * nx + i + pad] = 1;
    }
  }
  const d = squaredDistance(src, nx, ny);
  const bits = new Uint8Array(nx * ny);
  const r2 = r * r;
  for (let k = 0; k < bits.length; k++) bits[k] = d[k] <= r2 ? 1 : 0;
  return { nx, ny, bits, pad };
}

/**
 * Every position of piece B that makes it hit piece A (A already grown by the gap). A position is the corner of B
 * from the corner of A, in cells. Outside this grid nothing hits. Built from the runs of each row, which is far
 * quicker than comparing cell by cell.
 */
interface Forbidden {
  x0: number;
  y0: number;
  w: number;
  h: number;
  bits: Uint8Array;
}

function forbidden(A: Dilated, B: Mask): Forbidden {
  const x0 = -(B.nx - 1) - A.pad;
  const y0 = -(B.ny - 1) - A.pad;
  const w = A.nx + B.nx - 1;
  const h = A.ny + B.ny - 1;
  const bits = new Uint8Array(w * h);
  const ra = runsOf(A);
  const rb = runsOf(B);
  for (let ya = 0; ya < A.ny; ya++) {
    if (ra[ya].length === 0) continue;
    for (let yb = 0; yb < B.ny; yb++) {
      if (rb[yb].length === 0) continue;
      const row = (ya - A.pad - yb - y0) * w;
      for (const [S, E] of ra[ya]) {
        for (const [s, e] of rb[yb]) {
          const from = S - e - A.pad - x0;
          const to = E - s - A.pad - x0;
          bits.fill(1, row + from, row + to + 1);
        }
      }
    }
  }
  return { x0, y0, w, h, bits };
}

function hits(F: Forbidden, dx: number, dy: number): boolean {
  const i = dx - F.x0;
  const j = dy - F.y0;
  return i >= 0 && j >= 0 && i < F.w && j < F.h && F.bits[j * F.w + i] === 1;
}

/** A repeating pattern: pieces at m·a + n·b, with a = (ax, 0) and b = (bx, by), in cells */
interface Lattice {
  turn: Turn;
  /** Size of the turned piece's grid */
  nx: number;
  ny: number;
  ax: number;
  bx: number;
  by: number;
  /** Cells per piece: fewer = tighter */
  area: number;
}

/**
 * The tightest patterns for a piece. collides(dx, dy) = the piece moved by (dx, dy) hits the piece where it was.
 * Tries ax from the first sideways distance that is clear (and 3 beyond), up to 32 shifts bx within ax, and for each
 * the first clear row distance by. Every nearby point of the pattern that could still hit is checked: beyond
 * spanX, spanY nothing can.
 */
function tightest(collides: (dx: number, dy: number) => boolean, spanX: number, spanY: number): Array<Pick<Lattice, 'ax' | 'bx' | 'by' | 'area'>> {
  const okA = (ax: number) => {
    for (let k = 1; k * ax <= spanX; k++) if (collides(k * ax, 0)) return false;
    return true;
  };
  const okB = (ax: number, bx: number, by: number) => {
    for (let n = 1; n * by <= spanY; n++) {
      const cx = n * bx;
      const mFrom = Math.ceil((-spanX - cx) / ax);
      const mTo = Math.floor((spanX - cx) / ax);
      for (let m = mFrom; m <= mTo; m++) {
        if (collides(cx + m * ax, n * by)) return false;
      }
    }
    return true;
  };
  let axMin = 1;
  while (axMin <= spanX + 1 && !okA(axMin)) axMin++;
  const found: Array<Pick<Lattice, 'ax' | 'bx' | 'by' | 'area'>> = [];
  let bestArea = Number.POSITIVE_INFINITY;
  for (let ax = axMin; ax <= axMin + 3 && ax <= spanX + 1; ax++) {
    if (!okA(ax)) continue;
    const step = Math.max(1, Math.floor(ax / 32));
    for (let bx = 0; bx < ax; bx += step) {
      for (let by = 1; by <= spanY + 1; by++) {
        if (ax * by >= bestArea * 1.5) break;
        if (okB(ax, bx, by)) {
          const area = ax * by;
          bestArea = Math.min(bestArea, area);
          found.push({ ax, bx, by, area });
          break;
        }
      }
    }
  }
  return found.sort((p, q) => p.area - q.area).slice(0, KEEP);
}

/** A piece made ready for any sheet: it depends on the outline and the gap only */
export interface NestPiece {
  /** The box of the outline, for the plain grid */
  w: number;
  h: number;
  /** Width of a cell, and the size of the unturned piece's grid */
  c: number;
  gridW: number;
  gridH: number;
  gap: number;
  lattices: Lattice[];
}

export function prepareNest(poly: Pt[], gap: number): NestPiece {
  const w = Math.max(...poly.map((p) => p[0]));
  const h = Math.max(...poly.map((p) => p[1]));
  const c = Math.max(1, Math.ceil(Math.max(w, h) / MAX_CELLS), Math.ceil((Math.max(w, h) + 2 * gap) / MAX_SPAN_CELLS));
  const nx = Math.max(1, Math.ceil(w / c));
  const ny = Math.max(1, Math.ceil(h / c));
  const base = rasterize(poly, c, nx, ny);
  // Grow by the gap + a cell's diagonal (each of two pieces may fill only part of the cell it touches) + 0.1 cell
  // (walking the edge in eighths can miss a cell it only grazes): pieces never sit closer than the real gap
  const r = gap / c + Math.SQRT2 + 0.1;
  const lattices: Lattice[] = [];
  for (const turn of [0, 90] as const) {
    const S = turn === 90 ? quarterTurn(base) : base;
    const grown = dilate(S, r);
    const F = forbidden(grown, S);
    const collides = (dx: number, dy: number) => hits(F, dx, dy) || hits(F, -dx, -dy);
    for (const l of tightest(collides, S.nx + grown.pad, S.ny + grown.pad)) {
      lattices.push({ turn, nx: S.nx, ny: S.ny, ...l });
    }
  }
  lattices.sort((p, q) => p.area - q.area);
  return { w, h, c, gridW: nx * c, gridH: ny * c, gap, lattices };
}

/** The same for a cut line in cm, as the order page holds it and the payment check (lib/pay/price.ts) is sent it */
export const prepareNestCm = (outline: Pt[], gap: number): NestPiece => prepareNest(outline.map(([x, y]) => [cmToU(x), cmToU(y)]), gap);

/** Where to draw a piece so that, once turned, the corner of its box (gw × gh before turning) is at (x, y) */
function placementAt(x: number, y: number, turn: Turn, gh: number): Placement {
  return { x: turn === 90 ? x + gh : x, y, rotation: turn };
}

/** Row n of a pattern on a sheet W wide: where its first piece starts, and how many pieces fit */
function rowOf(l: Lattice, n: number, c: number, W: number): { x: number; y: number; count: number } {
  const first = (((n * l.bx) % l.ax) + l.ax) % l.ax;
  const x = first * c;
  const wide = l.nx * c;
  return { x, y: n * l.by * c, count: W >= x + wide ? Math.floor((W - wide - x) / (l.ax * c)) + 1 : 0 };
}

function gridPlacements(piece: NestPiece, blocks: Block[]): Placement[] {
  const out: Placement[] = [];
  for (const b of blocks) {
    for (let j = 0; j < b.rows; j++) {
      for (let i = 0; i < b.cols; i++) {
        if (out.length >= MAX_PLACEMENTS) return out;
        out.push(placementAt(b.x + i * (b.w + piece.gap), b.y + j * (b.h + piece.gap), b.rotated ? 90 : 0, piece.h));
      }
    }
  }
  return out;
}

/** The most pieces on an area W × H (margins already taken off) */
export function nestOnSheet(piece: NestPiece, W: number, H: number): SheetLayout {
  const { c } = piece;
  const grid = rectOnSheet(W, H, piece.w, piece.h, piece.gap);
  let best: { count: number; lattice: Lattice | null } = { count: grid.count, lattice: null };
  const rows = function* (l: Lattice) {
    for (let n = 0; ; n++) {
      const row = rowOf(l, n, c, W);
      if (row.y + l.ny * c > H) return;
      yield row;
    }
  };
  for (const l of piece.lattices) {
    let count = 0;
    for (const row of rows(l)) count += row.count;
    if (count > best.count) best = { count, lattice: l };
  }
  const l = best.lattice;
  if (!l) return { count: grid.count, blocks: [], staggered: false, placements: gridPlacements(piece, grid.blocks), nested: false };

  const placements: Placement[] = [];
  for (const row of rows(l)) {
    for (let k = 0; k < row.count && placements.length < MAX_PLACEMENTS; k++) {
      placements.push(placementAt(row.x + k * l.ax * c, row.y, l.turn, piece.gridH));
    }
    if (placements.length >= MAX_PLACEMENTS) break;
  }
  return { count: best.count, blocks: [], staggered: false, placements, nested: true };
}
