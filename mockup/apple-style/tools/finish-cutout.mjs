// Turns a subject-*.png from subject.swift into a finished cut-out:
// keeps only the largest piece (drops stray bits), crops to it with a margin, and saves PNG + WebP.
// Usage: [FADE=<px>] node finish-cutout.mjs <subject png> <output path without extension>
import { createRequire } from 'node:module';
const require = createRequire('/Users/kongphop/Project/SEO-bsmart/package.json');
const sharp = require('sharp');
const [input, output] = process.argv.slice(2);
const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const { width, height } = info;
const solid = (p) => data[p * 4 + 3] > 12;

// label every connected piece, remember the biggest
const label = new Int32Array(width * height);
let best = 0, bestSize = 0, count = 0;
const stack = [];
for (let start = 0; start < width * height; start++) {
  if (label[start] || !solid(start)) continue;
  count++;
  let size = 0;
  stack.push(start); label[start] = count;
  while (stack.length) {
    const p = stack.pop(); size++;
    const x = p % width, y = (p - x) / width;
    for (const q of [x > 0 ? p - 1 : -1, x < width - 1 ? p + 1 : -1, y > 0 ? p - width : -1, y < height - 1 ? p + width : -1]) {
      if (q >= 0 && !label[q] && solid(q)) { label[q] = count; stack.push(q); }
    }
  }
  if (size > bestSize) { bestSize = size; best = count; }
}
let x0 = width, y0 = height, x1 = 0, y1 = 0;
for (let p = 0; p < width * height; p++) {
  if (label[p] !== best) { data[p * 4 + 3] = 0; continue; }
  const x = p % width, y = (p - x) / width;
  if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
}
const pad = 24;
const box = { left: Math.max(0, x0 - pad), top: Math.max(0, y0 - pad) };
box.width = Math.min(width, x1 + pad + 1) - box.left; box.height = Math.min(height, y1 + pad + 1) - box.top;
// where the piece runs off the photo it would end in a straight cut: fade it out there instead
const fade = Number(process.env.FADE || 0);
if (fade > 0) {
  const ease = (d) => { const t = Math.min(1, Math.max(0, d / fade)); return t * t * (3 - 2 * t); };
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    let k = 1;
    if (x0 === 0) k *= ease(x); if (x1 === width - 1) k *= ease(width - 1 - x);
    if (y0 === 0) k *= ease(y); if (y1 === height - 1) k *= ease(height - 1 - y);
    if (k < 1) data[(y * width + x) * 4 + 3] = Math.round(data[(y * width + x) * 4 + 3] * k);
  }
}
const cut = sharp(data, { raw: { width, height, channels: 4 } }).extract(box);
await cut.clone().png().toFile(`${output}.png`);
await cut.clone().webp({ quality: 92, alphaQuality: 100 }).toFile(`${output}.webp`);
const touches = [x0 === 0 && 'left', y0 === 0 && 'top', x1 === width - 1 && 'right', y1 === height - 1 && 'bottom'].filter(Boolean);
console.log(output.split('/').pop(), `${box.width}x${box.height}`, `pieces: ${count}`, touches.length ? `touches the photo's ${touches.join(', ')} edge` : 'clear of the photo edges');
