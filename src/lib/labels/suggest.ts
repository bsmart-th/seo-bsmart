// What the customer's picture says about the size of its label, for step 3 of the label order (size-help.ts):
// sizes to offer, and whether the picture has enough pixels for the size typed. Numbers only, no page.
// A picture file knows its pixels and so its proportion. Only some files also say how large they are in print.

export interface Pixels {
  width: number;
  height: number;
}

export interface Size {
  widthCm: number;
  heightCm: number;
}

/** A size offered to the customer */
export interface SizeIdea extends Size {
  /** The size the file itself says it has, not one worked out from its proportion */
  fromFile: boolean;
}

/**
 * The shop's call: printed with fewer of the picture's pixels to the inch than this, a label may look broken up.
 * 150 is the usual floor for print (300 is the ideal). Sizes below it are not offered, and a typed one gets a warning.
 */
export const LOW_DPI = 150;
/** A file that says less than this to the inch carries a screen default (72, 96, 144), not a print size */
const FILE_DPI_MIN = 150;
const INCH_CM = 2.54;
/** No size is offered with a side shorter than this (mm) */
const SIDE_MIN_MM = 10;
/** How far an offered size may be from the picture's proportion: 1 mm on a 10 cm label */
const FIT = 0.01;
/**
 * The longer side of the sizes offered from the proportion (mm): one size from each band, as near to `best` as
 * round numbers allow.
 */
const BANDS = [
  { from: 30, to: 55, best: 40 },
  { from: 60, to: 85, best: 70 },
  { from: 90, to: 120, best: 100 },
];

/** How hard a length is to read: 0 = whole centimetres, 1 = half centimetres, 3 = any millimetre */
const roughness = (mm: number) => (mm % 10 === 0 ? 0 : mm % 5 === 0 ? 1 : 3);

/**
 * How many of the picture's pixels go into an inch on a label of this size. The picture is shown whole and never
 * stretched (preview.ts), so the side that fills the label first decides.
 */
export const printedDpi = (pixels: Pixels, { widthCm, heightCm }: Size): number =>
  Math.max(pixels.width / widthCm, pixels.height / heightCm) * INCH_CM;

/** The size the file says it has, to the millimetre. null = it does not say, or what it says is a screen default. */
export function fileSize(pixels: Pixels, perCm: number | null): Size | null {
  if (perCm === null || perCm * INCH_CM < FILE_DPI_MIN) return null;
  const size = { widthCm: Math.round((pixels.width / perCm) * 10) / 10, heightCm: Math.round((pixels.height / perCm) * 10) / 10 };
  return Math.min(size.widthCm, size.heightCm) * 10 < SIDE_MIN_MM ? null : size;
}

/** Up to three sizes in the picture's proportion, small to large, in numbers as round as the proportion allows */
export function proportionSizes(pixels: Pixels): Size[] {
  const wide = pixels.width >= pixels.height;
  const ratio = wide ? pixels.width / pixels.height : pixels.height / pixels.width;
  const sizes: Size[] = [];
  for (const band of BANDS) {
    let pick: { long: number; short: number; cost: number } | null = null;
    for (let long = band.from; long <= band.to; long += 5) {
      const exact = long / ratio;
      // the shorter side to the centimetre, the half centimetre or the millimetre: whichever still fits the picture
      for (const grain of [10, 5, 1]) {
        const short = Math.round(exact / grain) * grain;
        if (short < SIDE_MIN_MM || Math.abs(short - exact) > FIT * exact) continue;
        // round numbers first, then the nearest to the band's best size
        const cost = (roughness(long) + roughness(short)) * 1000 + Math.abs(long - band.best);
        if (!pick || cost < pick.cost) pick = { long, short, cost };
      }
    }
    if (pick) sizes.push(wide ? { widthCm: pick.long / 10, heightCm: pick.short / 10 } : { widthCm: pick.short / 10, heightCm: pick.long / 10 });
  }
  return sizes;
}

/**
 * The sizes to offer for a rectangle: the file's own size first when it says one, then sizes in its proportion.
 * A size at which the picture would look broken up is left out.
 */
export function sizeIdeas(pixels: Pixels, perCm: number | null): SizeIdea[] {
  const file = fileSize(pixels, perCm);
  const ideas: SizeIdea[] = file ? [{ ...file, fromFile: true }] : [];
  for (const size of proportionSizes(pixels)) {
    if (printedDpi(pixels, size) < LOW_DPI) continue;
    if (file && file.widthCm === size.widthCm && file.heightCm === size.heightCm) continue;
    ideas.push({ ...size, fromFile: false });
  }
  return ideas;
}
