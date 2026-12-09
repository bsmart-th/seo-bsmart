// Splits the shop's logo picture (white and black artwork on an orange square) into two see-through layers:
// "light" = what is white in the picture (the B-smart wordmark and the word "Media"), "dark" = what is black.
// Each layer is saved in the colours the label drawings need.
import { createRequire } from 'node:module';
const require = createRequire('/Users/kongphop/Project/SEO-bsmart/package.json');
const sharp = require('sharp');
const [src, out] = process.argv.slice(2);
const { data, info } = await sharp(src).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const { width, height } = info;
// the orange of the background, read from a corner
const bg = [data[30 * width * 3 + 90], data[30 * width * 3 + 91], data[30 * width * 3 + 92]];
console.log('picture', width, 'x', height, '| background orange', bg.map((v) => v.toString(16).padStart(2, '0')).join(''));
const light = new Uint8Array(width * height), dark = new Uint8Array(width * height);
const clamp = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
let x0 = width, y0 = height, x1 = 0, y1 = 0;
for (let p = 0; p < width * height; p++) {
  const r = data[p * 3], b = data[p * 3 + 2];
  light[p] = clamp((b - bg[2] - 18) / (255 - bg[2] - 36));   // blue rises from orange to white
  dark[p] = clamp((bg[0] - r - 18) / (bg[0] - 40 - 36));      // red falls from orange to black
  if (light[p] > 40 || dark[p] > 40) { const x = p % width, y = (p - x) / width; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
}
const pad = 6;
const box = { left: x0 - pad, top: y0 - pad, width: x1 - x0 + 1 + pad * 2, height: y1 - y0 + 1 + pad * 2 };
console.log('logo box', JSON.stringify(box));
const layer = async (alpha, [r, g, b], name) => {
  const rgba = Buffer.alloc(width * height * 4);
  for (let p = 0; p < width * height; p++) { rgba[p * 4] = r; rgba[p * 4 + 1] = g; rgba[p * 4 + 2] = b; rgba[p * 4 + 3] = alpha[p]; }
  await sharp(rgba, { raw: { width, height, channels: 4 } }).extract(box).png().toFile(`${out}/${name}.png`);
};
const ORANGE = [0xF6, 0x92, 0x1E], INK = [0x23, 0x1F, 0x20], WHITE = [255, 255, 255], BROWN = [0x4A, 0x33, 0x1F];
await layer(light, WHITE, 'light-white');
await layer(light, ORANGE, 'light-orange');
await layer(light, BROWN, 'light-brown');
await layer(dark, INK, 'dark-ink');
await layer(dark, WHITE, 'dark-white');
await layer(dark, BROWN, 'dark-brown');
// one solid shape a little bigger than the whole logo: the white backing of a sticker cut to the logo's outline
const union = Buffer.alloc(width * height);
for (let p = 0; p < width * height; p++) union[p] = Math.max(light[p], dark[p]);
// grow the shape: blur it wide, keep everything the blur reached, then soften the new edge a little.
// (Three separate steps: sharp runs the operations of one chain in its own order, not the order they are written.)
const wide = await sharp(union, { raw: { width, height, channels: 1 } }).extract(box).extend({ top: 40, bottom: 40, left: 40, right: 40, background: '#000000' }).blur(14).extractChannel(0).raw().toBuffer({ resolveWithObject: true });
const grown = Buffer.from(wide.data.map((v) => (v > 14 ? 255 : 0)));
{
  // a cut sticker has no tiny holes inside it: keep as "outside" only what can be reached from the picture's edge
  const W = wide.info.width, H = wide.info.height;
  const outside = new Uint8Array(W * H);
  const stack = [];
  for (let x = 0; x < W; x++) stack.push(x, (H - 1) * W + x);
  for (let y = 0; y < H; y++) stack.push(y * W, y * W + W - 1);
  while (stack.length) {
    const q = stack.pop();
    if (outside[q] || grown[q]) continue;
    outside[q] = 1;
    const x = q % W;
    if (x > 0) stack.push(q - 1);
    if (x < W - 1) stack.push(q + 1);
    if (q >= W) stack.push(q - W);
    if (q < W * (H - 1)) stack.push(q + W);
  }
  for (let q = 0; q < W * H; q++) if (!outside[q]) grown[q] = 255;
}
const padded = await sharp(grown, { raw: { width: wide.info.width, height: wide.info.height, channels: 1 } }).blur(1.8).extractChannel(0).raw().toBuffer({ resolveWithObject: true });
const w2 = padded.info.width, h2 = padded.info.height;
const back = Buffer.alloc(w2 * h2 * 4, 255);
for (let p = 0; p < w2 * h2; p++) back[p * 4 + 3] = padded.data[p];
await sharp(back, { raw: { width: w2, height: h2, channels: 4 } }).png().toFile(`${out}/contour-white.png`);
console.log('contour backing', w2, 'x', h2, '(the logo sits 40 px in from each side)');
