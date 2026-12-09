// Work on a picture as a grid of cells: 1 = artwork, 0 = background.
// Used by trace.ts to tidy the artwork before its cut line is drawn.
import { squaredDistance } from './distance';

/** Parts no further apart than this share of the picture's longer side are one group (the letters of a line) */
const GROUP_RATIO = 0.02;
/** A group smaller than this share of the largest group is left out (specks of dust, crop marks) */
const PART_MIN_RATIO = 0.02;
/** Parts are joined across a gap of at most this share of the longer side; further apart they are not one piece */
const MAX_LINK_RATIO = 0.5;

/** Fills the holes inside the artwork: background that cannot be reached from the edge of the grid */
export function fillHoles(mask: Uint8Array, w: number, h: number): void {
  const seen = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;
  const push = (k: number) => {
    if (!mask[k] && !seen[k]) {
      seen[k] = 1;
      queue[tail++] = k;
    }
  };
  for (let x = 0; x < w; x++) {
    push(x);
    push((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    push(y * w);
    push(y * w + w - 1);
  }
  while (head < tail) {
    const k = queue[head++];
    const x = k % w;
    if (x > 0) push(k - 1);
    if (x < w - 1) push(k + 1);
    if (k >= w) push(k - w);
    if (k < (h - 1) * w) push(k + w);
  }
  for (let k = 0; k < mask.length; k++) if (!mask[k] && !seen[k]) mask[k] = 1;
}

/** Numbers the parts that touch side to side. label 0 = background; sizes[id] = cells in part id. */
function labelParts(mask: Uint8Array, w: number, h: number): { label: Int32Array; sizes: number[]; largest: number } {
  const label = new Int32Array(w * h);
  const queue = new Int32Array(w * h);
  const sizes: number[] = [0];
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || label[start]) continue;
    const id = sizes.length;
    let head = 0;
    let tail = 0;
    label[start] = id;
    queue[tail++] = start;
    while (head < tail) {
      const k = queue[head++];
      const x = k % w;
      const next = [x > 0 ? k - 1 : -1, x < w - 1 ? k + 1 : -1, k >= w ? k - w : -1, k < (h - 1) * w ? k + w : -1];
      for (const n of next) {
        if (n >= 0 && mask[n] && !label[n]) {
          label[n] = id;
          queue[tail++] = n;
        }
      }
    }
    sizes.push(tail);
  }
  let largest = 0;
  for (let id = 1; id < sizes.length; id++) {
    if (sizes[id] > sizes[largest]) largest = id;
  }
  return { label, sizes, largest };
}

export function partCount(mask: Uint8Array, w: number, h: number): number {
  return labelParts(mask, w, h).sizes.length - 1;
}

/** Keeps only the largest part. Returns how many parts there were. */
export function keepLargest(mask: Uint8Array, w: number, h: number): number {
  const { label, sizes, largest } = labelParts(mask, w, h);
  for (let k = 0; k < mask.length; k++) mask[k] = label[k] === largest ? 1 : 0;
  return sizes.length - 1;
}

/**
 * Grows the mask by r, then shrinks it back by r: narrow gaps between parts are filled with a curve
 * and the outer edge stays where it was. The result covers every cell of the mask given.
 */
function closing(mask: Uint8Array, w: number, h: number, r: number): Uint8Array {
  // r + 1 spare cells all round, so the grown shape never meets the edge of the grid and shrinks back correctly
  const p = r + 1;
  const bw = w + 2 * p;
  const bh = h + 2 * p;
  const grid = new Uint8Array(bw * bh);
  for (let y = 0; y < h; y++) {
    grid.set(mask.subarray(y * w, (y + 1) * w), (y + p) * bw + p);
  }
  const r2 = r * r;
  const near = squaredDistance(grid, bw, bh);
  for (let k = 0; k < grid.length; k++) grid[k] = near[k] > r2 ? 1 : 0;
  const far = squaredDistance(grid, bw, bh);
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      out[y * w + x] = far[(y + p) * bw + x + p] > r2 ? 1 : 0;
    }
  }
  return out;
}

/** Smallest radius that makes every part touch when grown (half the gap between parts). More than max = 0. */
function linkRadius(mask: Uint8Array, w: number, h: number, max: number): number {
  const near = squaredDistance(mask, w, h);
  const grown = new Uint8Array(w * h);
  const linked = (r: number) => {
    for (let k = 0; k < grown.length; k++) grown[k] = near[k] <= r * r ? 1 : 0;
    return partCount(grown, w, h) === 1;
  };
  if (!linked(max)) return 0;
  let lo = 1;
  let hi = max;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (linked(mid)) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

/**
 * Joins all the parts into one piece, with the smallest closing radius that does it (starting at `hint` when given).
 * Returns the radius used. 0 = too far apart to join, and the mask is left as it was.
 */
export function bridge(mask: Uint8Array, w: number, h: number, hint: number): number {
  const max = Math.ceil(Math.max(w, h) * MAX_LINK_RATIO);
  let r = hint || linkRadius(mask, w, h, max);
  // Growing until the parts just touch is not enough: the join can vanish when shrinking back. Raise the radius until it holds.
  while (r > 0 && r <= max) {
    const closed = closing(mask, w, h, r);
    if (partCount(closed, w, h) === 1) {
      mask.set(closed);
      return r;
    }
    r = Math.ceil(r * 1.25) + 1;
  }
  return 0;
}

/**
 * Groups the parts that lie close together, then removes from `art` every group with too little artwork in it,
 * so a speck neither changes the size nor gets joined into the cut line. Returns how many groups are left.
 */
export function keepGroups(art: Uint8Array, w: number, h: number): number {
  const reach = Math.max(1, Math.max(w, h) * GROUP_RATIO);
  const near = squaredDistance(art, w, h);
  const grown = new Uint8Array(w * h);
  for (let k = 0; k < grown.length; k++) {
    grown[k] = near[k] <= reach * reach ? 1 : 0;
  }
  const { label, sizes } = labelParts(grown, w, h);
  const ink = new Array<number>(sizes.length).fill(0);
  for (let k = 0; k < art.length; k++) if (art[k]) ink[label[k]]++;
  let most = 0;
  for (const n of ink) if (n > most) most = n;
  const big = ink.map((n) => n > 0 && n >= most * PART_MIN_RATIO);
  for (let k = 0; k < art.length; k++) if (art[k] && !big[label[k]]) art[k] = 0;
  return big.filter(Boolean).length;
}

/** The leftmost and rightmost column that has artwork */
export function artSpan(art: Uint8Array, w: number): { minX: number; maxX: number } {
  let minX = w;
  let maxX = -1;
  for (let k = 0; k < art.length; k++) {
    if (!art[k]) continue;
    const x = k % w;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
  }
  return { minX, maxX };
}
