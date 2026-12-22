// The print size a picture file says it has: how many of its pixels go into one centimetre.
// A PNG keeps it in its pHYs chunk, a JPEG in its JFIF header or its EXIF block. A WEBP is not read.
// Many files carry none, or a screen default (72 or 96 an inch) that says nothing about print: suggest.ts
// decides what to believe. Only the head of the file is read; nothing leaves the browser.

/** These parts come before the picture data. An unusually large colour profile in front of them hides them. */
const HEAD_BYTES = 1024 * 1024;
const INCH_CM = 2.54;
/** Across and down must agree this closely, or the file has no single size to offer */
const SQUARE = 0.01;

interface Density {
  x: number;
  y: number;
}

/** Pixels in one centimetre as the file says, the same across and down. null = the file does not say. */
export async function fileDensity(file: Blob): Promise<number | null> {
  try {
    const head = new DataView(await file.slice(0, HEAD_BYTES).arrayBuffer());
    const found = isPng(head) ? pngDensity(head) : isJpeg(head) ? jpegDensity(head) : null;
    if (!found || !(found.x > 0) || !(found.y > 0)) return null;
    return Math.abs(found.x - found.y) <= SQUARE * found.x ? found.x : null;
  } catch {
    // a cut-off or broken header: the picture itself may still open, it just has no size to offer
    return null;
  }
}

const text = (view: DataView, at: number, length: number) =>
  String.fromCharCode(...Array.from({ length }, (_, i) => view.getUint8(at + i)));

const isPng = (view: DataView) => view.byteLength > 8 && view.getUint32(0) === 0x89504e47;
const isJpeg = (view: DataView) => view.byteLength > 4 && view.getUint16(0) === 0xffd8;

/** PNG: chunks of [length, name, data, check]. pHYs holds pixels a metre, and comes before the picture data. */
function pngDensity(view: DataView): Density | null {
  let at = 8;
  while (at + 12 <= view.byteLength) {
    const length = view.getUint32(at);
    const name = text(view, at + 4, 4);
    if (name === 'IDAT' || name === 'IEND') return null;
    if (name === 'pHYs') {
      // unit 1 = metre; 0 = only the shape of a pixel, no size
      return view.getUint8(at + 16) === 1 ? { x: view.getUint32(at + 8) / 100, y: view.getUint32(at + 12) / 100 } : null;
    }
    at += 12 + length;
  }
  return null;
}

/**
 * JPEG: segments of [FF, marker, length, data] up to the picture data. The size may be in the JFIF header, in the
 * EXIF block, or in both. Two that disagree (a tool changed one and left the other) are not believed.
 */
function jpegDensity(view: DataView): Density | null {
  let jfif: Density | null = null;
  let exif: Density | null = null;
  let at = 2;
  while (at + 4 <= view.byteLength && view.getUint8(at) === 0xff) {
    const marker = view.getUint8(at + 1);
    // start of the picture data, or the end of the file
    if (marker === 0xda || marker === 0xd9) break;
    const length = view.getUint16(at + 2);
    const data = at + 4;
    const end = Math.min(at + 2 + length, view.byteLength);
    if (marker === 0xe0 && end - data >= 12 && text(view, data, 5) === 'JFIF\0') {
      // unit 1 = an inch, 2 = a centimetre; 0 = only the shape of a pixel
      const unit = view.getUint8(data + 7);
      const per = unit === 1 ? INCH_CM : unit === 2 ? 1 : 0;
      if (per) jfif = { x: view.getUint16(data + 8) / per, y: view.getUint16(data + 10) / per };
    }
    if (marker === 0xe1 && end - data >= 14 && text(view, data, 6) === 'Exif\0\0') exif = exifDensity(view, data + 6, end);
    at += 2 + length;
  }
  if (jfif && exif) return Math.abs(jfif.x - exif.x) <= SQUARE * jfif.x && Math.abs(jfif.y - exif.y) <= SQUARE * jfif.y ? jfif : null;
  return jfif ?? exif;
}

/** EXIF is a small TIFF file: a list of numbered entries. 282 and 283 are the density, 296 its unit. */
function exifDensity(view: DataView, start: number, end: number): Density | null {
  const little = view.getUint16(start) === 0x4949;
  const list = start + view.getUint32(start + 4, little);
  if (list + 2 > end) return null;
  const count = view.getUint16(list, little);
  let x = 0;
  let y = 0;
  /** 2 = an inch (also when the entry is missing), 3 = a centimetre */
  let unit = 2;
  /** A fraction kept elsewhere in the block: two whole numbers */
  const fraction = (entry: number) => {
    const at = start + view.getUint32(entry + 8, little);
    if (at + 8 > end) return 0;
    return view.getUint32(at, little) / view.getUint32(at + 4, little);
  };
  for (let i = 0; i < count; i++) {
    const entry = list + 2 + i * 12;
    if (entry + 12 > end) break;
    const tag = view.getUint16(entry, little);
    if (tag === 282) x = fraction(entry);
    if (tag === 283) y = fraction(entry);
    if (tag === 296) unit = view.getUint16(entry + 8, little);
  }
  const per = unit === 2 ? INCH_CM : unit === 3 ? 1 : 0;
  return per && x > 0 && y > 0 ? { x: x / per, y: y / per } : null;
}
