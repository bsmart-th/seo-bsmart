// Reads the customer's picture (PNG, JPG) as the cut line of a label. Everything happens in the browser.
// A port of the ERP's free-shape-trace.ts: keep the two in step, so the website and the ERP give the same size.
//
// 1. Separate the artwork from the background. A picture with transparent parts: transparent = background.
//    Any other picture: the colour round its edge is the background, and what differs from it enough is artwork.
// 2. Group the parts that lie close together and drop the tiny groups (specks, crop marks).
//    Scale: real width of the artwork ÷ width of the artwork in the picture = cm per pixel.
// 3. Grow the artwork by the margin asked for, plus what the later steps may cut back in, fill the holes
//    and join separate parts (a logo with a phone number under it) into one piece.
// 4. Walk the edge, smooth it and drop points. Still more than MAX_POINTS: allow more error and grow again.
// 5. A line that is nearly a circle becomes a true circle that covers it (a round logo saved as JPG has a wobbly edge).
import { circlePolygon, nearCircle, simplify, smoothBoundary, traceBoundary, type Point } from './boundary';
import { smoothOutlinePath } from './curve';
import { squaredDistance } from './distance';
import { artSpan, bridge, fillHoles, keepGroups, keepLargest, partCount } from './mask';

export interface ImageLike {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

export interface TraceOptions {
  /** How far a colour must be from the background to count as artwork (RGB distance, 0–255). Not used with transparency. */
  threshold: number;
  /** Real width of the artwork (cm) */
  widthCm: number;
  /** Margin between the artwork and the cut line (mm) */
  offsetMm: number;
}

export interface TraceResult {
  /** The cut line (cm), with the corner of its box at (0, 0), to two decimals */
  outline: Point[];
  /** The box of the cut line (cm) = the size of the cut piece */
  widthCm: number;
  heightCm: number;
  /** Area of the piece ÷ area of its box */
  areaRatio: number;
  /** Where the whole picture sits (cm) from the corner of that box, for drawing the picture inside the piece */
  imageBox: { xCm: number; yCm: number; widthCm: number; heightCm: number };
  /** The cut line in picture pixels, for drawing over the picture. It may leave the picture by up to padPx. */
  pathPx: string;
  padPx: number;
  usedAlpha: boolean;
  /** Separate parts found (groups, not counting specks) */
  parts: number;
  /** The parts could be joined into one piece. false = too far apart, only the largest is used. */
  merged: boolean;
  /** The artwork fills almost the whole picture: the background was probably not found */
  full: boolean;
  /** The line was nearly a circle and is now a true one (width = height = diameter) */
  circle: boolean;
}

/** EMPTY no artwork found · OFFSET the margin is far larger than the artwork (a typing slip) · COMPLEX too detailed to thin out */
export type TraceError = { error: 'EMPTY' | 'OFFSET' | 'COMPLEX' };

/** Thin the line until it has no more points than this (the ERP's limit) */
const MAX_POINTS = 400;
/** Artwork over this share of the picture: the background was probably not found */
const FULL_RATIO = 0.97;
/** Thinning may cut in by at most this (pixels). Still over MAX_POINTS = too detailed. */
const MAX_EPS = 12;
/** Thinning starts this fine (pixels): a smoothed line stays round with few points */
const START_EPS = 0.35;
/** Smoothing may cut in by this much (pixels); the artwork is grown by it so the cut line stays clear */
const SMOOTH_SLACK = 1;

/** Enough transparent pixels to use as the background (over 0.5% of the picture) */
function hasAlpha(img: ImageLike): boolean {
  let n = 0;
  for (let k = 3; k < img.data.length; k += 4) if (img.data[k] < 128) n++;
  return n > (img.width * img.height) / 200;
}

/** The background colour = the median of the pixels round the edge of the picture */
function borderColor(img: ImageLike): [number, number, number] {
  const r: number[] = [];
  const g: number[] = [];
  const b: number[] = [];
  const add = (x: number, y: number) => {
    const k = (y * img.width + x) * 4;
    r.push(img.data[k]);
    g.push(img.data[k + 1]);
    b.push(img.data[k + 2]);
  };
  for (let x = 0; x < img.width; x++) {
    add(x, 0);
    add(x, img.height - 1);
  }
  for (let y = 1; y < img.height - 1; y++) {
    add(0, y);
    add(img.width - 1, y);
  }
  const mid = (a: number[]) => a.sort((p, q) => p - q)[a.length >> 1];
  return [mid(r), mid(g), mid(b)];
}

export function traceImage(img: ImageLike, opts: TraceOptions): TraceResult | TraceError {
  const { width: w, height: h, data } = img;
  const usedAlpha = hasAlpha(img);
  const art = new Uint8Array(w * h);
  if (usedAlpha) {
    for (let k = 0; k < art.length; k++) art[k] = data[k * 4 + 3] >= 128 ? 1 : 0;
  } else {
    const [br, bg, bb] = borderColor(img);
    const t2 = opts.threshold * opts.threshold;
    for (let k = 0; k < art.length; k++) {
      const dr = data[k * 4] - br;
      const dg = data[k * 4 + 1] - bg;
      const db = data[k * 4 + 2] - bb;
      art[k] = dr * dr + dg * dg + db * db > t2 ? 1 : 0;
    }
  }
  let count = 0;
  for (let k = 0; k < art.length; k++) count += art[k];
  if (!count) return { error: 'EMPTY' };
  const full = count > w * h * FULL_RATIO;
  const parts = keepGroups(art, w, h);
  const span = artSpan(art, w);
  // cm per pixel, from the width of the artwork (specks left out)
  const cmPerPx = opts.widthCm / (span.maxX - span.minX + 1);
  const offsetPx = Math.max(0, opts.offsetMm / 10 / cmPerPx);
  // A margin larger than the whole picture is a slip (or the width is still being typed): stop before the grid gets huge
  if (offsetPx > Math.max(w, h)) return { error: 'OFFSET' };
  const pad = Math.ceil(offsetPx + MAX_EPS + Math.SQRT2 + SMOOTH_SLACK) + 2;
  const pw = w + 2 * pad;
  const ph = h + 2 * pad;
  const src = new Uint8Array(pw * ph);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (art[y * w + x]) src[(y + pad) * pw + x + pad] = 1;
    }
  }
  const dist = squaredDistance(src, pw, ph);
  // Grow by the margin + eps (thinning cuts in by no more) + √2 (a point in a pixel is up to half a diagonal from
  // its centre, on both sides) + SMOOTH_SLACK. Whatever lies within the margin of the artwork is then still inside
  // the cut line after thinning. Over MAX_POINTS: raise eps and grow again.
  const mask = new Uint8Array(pw * ph);
  let eps = START_EPS;
  let merged = true;
  let link = 0;
  let poly: Point[] = [];
  /** The smoothed line before thinning, to test for a circle */
  let dense: Point[] = [];
  for (;;) {
    const r = offsetPx + eps + Math.SQRT2 + SMOOTH_SLACK;
    const r2 = r * r;
    for (let k = 0; k < mask.length; k++) mask[k] = dist[k] <= r2 ? 1 : 0;
    fillHoles(mask, pw, ph);
    // Letters of one group may still not touch (small margin): join whenever there is more than one part
    if (partCount(mask, pw, ph) > 1) {
      // The next round grows further, so the radius found now still joins the parts
      link = bridge(mask, pw, ph, link);
      fillHoles(mask, pw, ph);
    }
    merged = keepLargest(mask, pw, ph) === 1;
    // A point of the cut line sits where the distance to the artwork is exactly r (a straight guess between two
    // pixel centres), so the line has no stair steps. Where parts were joined or holes filled, the middle of the edge.
    const edgeT = (kin: number, kout: number) => {
      const fin = Math.sqrt(dist[kin]) - r;
      const fout = Math.sqrt(dist[kout]) - r;
      return fin <= 0 && fout > 0 ? fin / (fin - fout) : 0.5;
    };
    dense = smoothBoundary(traceBoundary(mask, pw, ph, edgeT));
    poly = simplify(dense, eps);
    if (poly.length <= MAX_POINTS) break;
    if (eps >= MAX_EPS) return { error: 'COMPLEX' };
    eps = Math.min(MAX_EPS, eps * 1.5);
  }
  // Nearly a circle → the true circle that covers the line, a little larger to allow for rounding the points to 0.01 cm
  const round = nearCircle(dense);
  if (round) poly = circlePolygon(round.cx, round.cy, round.r + (Math.SQRT2 * 0.005) / cmPerPx);
  const xs = poly.map((p) => p[0]);
  const ys = poly.map((p) => p[1]);
  const ox = Math.min(...xs);
  const oy = Math.min(...ys);
  const round2 = (v: number) => Math.round(v * 100) / 100;
  const outline = poly.map(([x, y]): Point => [round2((x - ox) * cmPerPx), round2((y - oy) * cmPerPx)]);
  const widthCm = Math.max(...outline.map((p) => p[0]));
  const heightCm = Math.max(...outline.map((p) => p[1]));
  let area2 = 0;
  for (let i = 0; i < outline.length; i++) {
    const [x1, y1] = outline[i];
    const [x2, y2] = outline[(i + 1) % outline.length];
    area2 += x1 * y2 - x2 * y1;
  }
  return {
    outline,
    widthCm,
    heightCm,
    areaRatio: widthCm && heightCm ? Math.abs(area2) / 2 / (widthCm * heightCm) : 0,
    // The picture's corner is at (pad, pad) of the padded grid; the corner of the cut line's box is at (ox, oy)
    imageBox: { xCm: (pad - ox) * cmPerPx, yCm: (pad - oy) * cmPerPx, widthCm: w * cmPerPx, heightCm: h * cmPerPx },
    pathPx: smoothOutlinePath(poly, 1, -pad, -pad, round ? 0.01 : 0),
    padPx: pad,
    usedAlpha,
    parts,
    merged,
    full,
    circle: round !== null,
  };
}
