// Draws a cut line as a smooth SVG path. A port of the ERP's smooth-outline.ts.
// The curve is a quadratic B-spline with the points of the line as its control points: it passes through the middle
// of every segment and rounds the corners, and it never leaves the box of the points, so it cannot grow past the
// piece size used for the layout. The points themselves are not changed.

type Pt = readonly [number, number];

/** With fewer points the line is drawn straight */
const MIN_POINTS = 4;
/** A circle made by trace.ts has 96 points; fewer than this is not treated as one */
const CIRCLE_MIN_POINTS = 32;
/**
 * Points (cm) that all lie this close to a circle round the middle of their box are the exact circle trace.ts makes
 * for a nearly round picture. The points are rounded to 0.01 cm; a line that follows real artwork strays far more.
 */
export const OUTLINE_CIRCLE_TOLERANCE_CM = 0.012;

const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
/** Cubic control point: two thirds of the way from the end to the quadratic control point */
const toward = (a: Pt, b: Pt): Pt => [a[0] + ((b[0] - a[0]) * 2) / 3, a[1] + ((b[1] - a[1]) * 2) / 3];
const fmt = (n: number) => String(+n.toFixed(4));

function circleOf(points: ReadonlyArray<Pt>, tolerance: number): { cx: number; cy: number; r: number } | null {
  if (points.length < CIRCLE_MIN_POINTS) return null;
  const xs = points.map((q) => q[0]);
  const ys = points.map((q) => q[1]);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  const r = Math.max(x1 - x0, y1 - y0) / 2;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  for (const [x, y] of points) {
    if (Math.abs(Math.hypot(x - cx, y - cy) - r) > tolerance) return null;
  }
  return { cx, cy, r };
}

/**
 * The SVG path of a closed line, multiplied by `scale` and moved by dx, dy.
 * circleTolerance > 0: points that form a circle are drawn as a true circle (two arcs). It is in the unit of the points.
 */
export function smoothOutlinePath(points: ReadonlyArray<Pt>, scale = 1, dx = 0, dy = 0, circleTolerance = 0): string {
  const p = (q: Pt) => `${fmt(q[0] * scale + dx)} ${fmt(q[1] * scale + dy)}`;
  const n = points.length;
  if (n === 0) return '';
  const round = circleTolerance > 0 ? circleOf(points, circleTolerance) : null;
  if (round) {
    const r = fmt(round.r * scale);
    const left = p([round.cx - round.r, round.cy]);
    const right = p([round.cx + round.r, round.cy]);
    return `M${left} A${r} ${r} 0 1 0 ${right} A${r} ${r} 0 1 0 ${left} Z`;
  }
  if (n < MIN_POINTS) return points.map((q, i) => `${i ? 'L' : 'M'}${p(q)}`).join(' ') + ' Z';
  // One curve per point: round point i, from the middle of the segment before it to the middle of the one after
  let from = mid(points[n - 1], points[0]);
  const curves = points.map((v, i) => {
    const to = mid(v, points[(i + 1) % n]);
    const curve = `C${p(toward(from, v))} ${p(toward(to, v))} ${p(to)}`;
    from = to;
    return curve;
  });
  return `M${p(mid(points[n - 1], points[0]))} ${curves.join(' ')} Z`;
}
