// Turns the edge of a mask into a line of points: walk the edge, smooth it, drop the points it does not need,
// and swap a nearly round line for a true circle.

export type Point = [number, number];

/** Smoothing averages each point with this many neighbours on either side (points are about a pixel apart) */
const SMOOTH = 2;
/** A line that strays from a circle by no more than this share of the radius counts as a circle */
const CIRCLE_TOLERANCE = 0.01;
/** Circles smaller than this radius (pixels) are not tested: too few points to tell */
const CIRCLE_MIN_RADIUS = 10;
/** Points on the circle that replaces a nearly round line */
const CIRCLE_POINTS = 96;

/** The edge that leaves corner (x, y) in direction e: its artwork pixel (ix, iy) and its outside pixel (ox, oy), from that corner */
const EDGE_PIXELS: Array<[number, number, number, number]> = [
  [0, 0, 0, -1],
  [-1, 0, 0, 0],
  [-1, -1, -1, 0],
  [0, -1, -1, -1],
];

/**
 * Walks round the mask along the pixel edges, keeping the artwork on the right-hand side. One point per pixel edge,
 * on the line from the centre of the artwork pixel to the centre of the outside pixel, at the share edgeT(inside, outside)
 * (0 = centre of the artwork pixel, 1 = centre of the outside pixel).
 * Directions: 0 right, 1 down, 2 left, 3 up (y points down). Pixel x covers x to x + 1.
 */
export function traceBoundary(mask: Uint8Array, w: number, h: number, edgeT: (kin: number, kout: number) => number): Point[] {
  const at = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x] === 1;
  let start = -1;
  for (let k = 0; k < mask.length; k++) {
    if (mask[k]) {
      start = k;
      break;
    }
  }
  if (start < 0) return [];
  const sx = start % w;
  const sy = Math.floor(start / w);
  // An edge that can be walked in direction e from corner (x, y): artwork on its right, none on its left
  const ok = (x: number, y: number, e: number) => {
    switch (e) {
      case 0:
        return at(x, y) && !at(x, y - 1);
      case 1:
        return at(x - 1, y) && !at(x, y);
      case 2:
        return at(x - 1, y - 1) && !at(x - 1, y);
      default:
        return at(x, y - 1) && !at(x - 1, y - 1);
    }
  };
  const step = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ];
  const pts: Point[] = [];
  let x = sx;
  let y = sy;
  let d = 0;
  const limit = 4 * (w + 1) * (h + 1);
  for (let i = 0; i < limit; i++) {
    const nd = [(d + 1) % 4, d, (d + 3) % 4].find((e) => ok(x, y, e));
    if (nd === undefined) break;
    const [ix, iy, ox, oy] = EDGE_PIXELS[nd];
    const t = edgeT((y + iy) * w + x + ix, (y + oy) * w + x + ox);
    pts.push([x + ix + 0.5 + t * (ox - ix), y + iy + 0.5 + t * (oy - iy)]);
    d = nd;
    x += step[d][0];
    y += step[d][1];
    if (x === sx && y === sy) break;
  }
  return pts;
}

/** Smooths a closed line: the small steps that are left disappear */
export function smoothBoundary(pts: Point[]): Point[] {
  const n = pts.length;
  if (n < 4 * SMOOTH) return pts;
  const out: Point[] = [];
  for (let i = 0; i < n; i++) {
    let sx = 0;
    let sy = 0;
    for (let k = -SMOOTH; k <= SMOOTH; k++) {
      const q = pts[(i + k + n) % n];
      sx += q[0];
      sy += q[1];
    }
    out.push([sx / (2 * SMOOTH + 1), sy / (2 * SMOOTH + 1)]);
  }
  return out;
}

/**
 * A nearly round line → the centre and the radius that covers every point. Anything else = null.
 * Fits the closest circle (least squares), then checks that no point strays from it by more than CIRCLE_TOLERANCE.
 */
export function nearCircle(pts: Point[]): { cx: number; cy: number; r: number } | null {
  const n = pts.length;
  if (n < 16) return null;
  // Centre (a, b) from x² + y² = 2ax + 2by + c. Move the points to their mean first, so the decimals stay exact.
  let mx = 0;
  let my = 0;
  for (const [x, y] of pts) {
    mx += x;
    my += y;
  }
  mx /= n;
  my /= n;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  let sxz = 0;
  let syz = 0;
  for (const [px, py] of pts) {
    const x = px - mx;
    const y = py - my;
    const z = x * x + y * y;
    sxx += x * x;
    syy += y * y;
    sxy += x * y;
    sxz += x * z;
    syz += y * z;
  }
  const det = 2 * (sxx * syy - sxy * sxy);
  if (Math.abs(det) < 1e-9) return null;
  const a = (sxz * syy - syz * sxy) / det + mx;
  const b = (syz * sxx - sxz * sxy) / det + my;
  let sum = 0;
  let far = 0;
  const d = pts.map(([x, y]) => Math.hypot(x - a, y - b));
  for (const v of d) {
    sum += v;
    if (v > far) far = v;
  }
  const mean = sum / n;
  if (mean < CIRCLE_MIN_RADIUS) return null;
  for (const v of d) {
    if (Math.abs(v - mean) > mean * CIRCLE_TOLERANCE) return null;
  }
  return { cx: a, cy: b, r: far };
}

/**
 * A circle as CIRCLE_POINTS points, placed so that neither the straight lines between them nor the curve drawn
 * through them (curve.ts) comes closer to the centre than r.
 */
export function circlePolygon(cx: number, cy: number, r: number): Point[] {
  const R = r / Math.cos(Math.PI / CIRCLE_POINTS);
  return Array.from({ length: CIRCLE_POINTS }, (_, i): Point => {
    const t = (2 * Math.PI * i) / CIRCLE_POINTS;
    return [cx + R * Math.cos(t), cy + R * Math.sin(t)];
  });
}

/** Drops points from a closed line (Douglas–Peucker): split it at the point furthest from the first, then thin each half */
export function simplify(pts: Point[], eps: number): Point[] {
  if (pts.length <= 4) return pts;
  let opp = 1;
  for (let i = 2; i < pts.length; i++) {
    const far = (p: Point) => Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1]);
    if (far(pts[i]) > far(pts[opp])) opp = i;
  }
  const closed = [...pts, pts[0]];
  const keep = new Uint8Array(closed.length);
  keep[0] = 1;
  keep[opp] = 1;
  const rec = (a: number, b: number) => {
    const [ax, ay] = closed[a];
    const [bx, by] = closed[b];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    let far = -1;
    let dist = 0;
    for (let i = a + 1; i < b; i++) {
      const dd = Math.abs((bx - ax) * (ay - closed[i][1]) - (ax - closed[i][0]) * (by - ay)) / len;
      if (dd > dist) {
        dist = dd;
        far = i;
      }
    }
    if (far >= 0 && dist > eps) {
      keep[far] = 1;
      rec(a, far);
      rec(far, b);
    }
  };
  rec(0, opp);
  rec(opp, closed.length - 1);
  return pts.filter((_, i) => keep[i] === 1);
}
