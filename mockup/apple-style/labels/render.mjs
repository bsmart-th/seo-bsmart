// Turns each .shot in labels.html into a picture with a see-through background (2x for sharp screens),
// trims the empty space around it, and saves PNG + WebP.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
const here = dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(import.meta.url)(process.env.PW);
const sharp = createRequire('/Users/kongphop/Project/SEO-bsmart/package.json')('sharp');
const out = process.env.OUT;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 900, height: 700 }, deviceScaleFactor: 2 });
await page.goto(`file://${here}/labels.html`, { waitUntil: 'load' });
// with a name after the command, only that picture is made
const only = process.argv[2];
for (const id of (await page.locator('.shot').evaluateAll((list) => list.map((el) => el.id))).filter((id) => !only || id === only)) {
  const png = await page.locator(`#${id}`).screenshot({ omitBackground: true });
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let x0 = info.width, y0 = info.height, x1 = 0, y1 = 0;
  for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) {
    if (data[(y * info.width + x) * 4 + 3] > 6) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  const pad = 16;
  const box = { left: Math.max(0, x0 - pad), top: Math.max(0, y0 - pad) };
  box.width = Math.min(info.width, x1 + pad) - box.left; box.height = Math.min(info.height, y1 + pad) - box.top;
  const touches = x0 === 0 || y0 === 0 || x1 === info.width - 1 || y1 === info.height - 1;
  await sharp(png).extract(box).png().toFile(`${out}/label-sample-${id}.png`);
  await sharp(png).extract(box).webp({ quality: 92, alphaQuality: 100 }).toFile(`${out}/label-sample-${id}.webp`);
  console.log(id, `${box.width}x${box.height}`, touches ? 'WARNING: drawing is cut off at the edge of its frame' : 'fits its frame');
}
await browser.close();
