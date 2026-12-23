// Help with the size of a label in step 3 of the label order (LabelShape.astro), once the design is a picture:
// sizes that fit the picture, offered as buttons, and a caution when the picture has too few pixels for the size
// typed. The numbers come from suggest.ts. A PDF, or no design yet, gets neither.
// A rectangle is offered sizes in the picture's proportion. A circle and a label cut along the picture have one
// number to fill (the diameter, the width of the artwork), so they are offered that number alone.
import type { LabelShape, Sheet } from './catalog';
import type { ReadPicture } from './outline/read';
import type { PictureCut } from './picture';
import { formatNumber as n } from './quote';
import { LOW_DPI, printedDpi, sizeIdeas, type Pixels, type Size } from './suggest';

/** How the form stands */
export interface SizeNow {
  shape: LabelShape;
  /** The design as a picture. null = no design, or a PDF. */
  picture: ReadPicture | null;
  /** The size as typed (cm); NaN = not a number yet. For a label cut along the picture, widthCm is the width of the artwork. */
  widthCm: number;
  heightCm: number;
  /** The cut line of a label cut along the picture, once it is found */
  cut: PictureCut | null;
  sheet: Sheet;
}

export interface SizeHelp {
  /** Call on every change of the form */
  update(now: SizeNow): void;
}

/** A size on a button. Without heightCm the button fills the width box only (a circle, or the width of the artwork). */
interface Offer {
  text: string;
  widthCm: number;
  heightCm?: number;
}

/** Below this (cm) a size is not worth advising: the customer needs a better file */
const ADVICE_MIN_CM = 0.5;

const same = (a: number, b: number) => Math.abs(a - b) < 0.001;

/** Does a piece of this size fit on the sheet, either way round? */
function fitsSheet({ widthCm, heightCm }: Size, sheet: Sheet): boolean {
  const W = sheet.widthCm - (2 * sheet.marginMm) / 10;
  const H = sheet.lengthCm - (2 * sheet.marginMm) / 10;
  return Math.min(widthCm, heightCm) <= Math.min(W, H) && Math.max(widthCm, heightCm) <= Math.max(W, H);
}

/**
 * The pixels that fill the label, whose proportion and count decide the sizes offered. null = not known yet.
 * A rectangle takes the whole picture. A circle holds the picture whole inside its box (preview.ts), so the longer
 * side of the picture is its diameter. A label cut along the picture is filled by the artwork, a part of the picture.
 */
function filling({ shape, picture, widthCm, cut }: SizeNow): Pixels | null {
  if (!picture) return null;
  const { pixels } = picture;
  if (shape === 'rect') return pixels;
  if (shape === 'circle') {
    const across = Math.max(pixels.width, pixels.height);
    return { width: across, height: across };
  }
  if (!cut) return null;
  // The cut line runs outside the artwork by the same distance on every side (the margin asked for, and a little
  // more). The piece is wider than the artwork by twice that; taking as much off its height leaves the artwork's own.
  const heightCm = cut.heightCm - Math.max(0, cut.widthCm - widthCm);
  if (!(heightCm > 0)) return null;
  // the artwork is the same part of the picture at any size
  const width = pixels.width * (widthCm / cut.art.widthCm);
  return { width, height: (width * heightCm) / widthCm };
}

function offersFor(now: SizeNow): Offer[] {
  const pixels = filling(now);
  if (!pixels || !now.picture) return [];
  const ideas = sizeIdeas(pixels, now.picture.perCm).filter((idea) => fitsSheet(idea, now.sheet));
  const named = (fromFile: boolean, size: string) => `${fromFile ? 'ขนาดในไฟล์ ' : ''}${size} ซม.`;
  if (now.shape === 'rect') {
    return ideas.map((idea) => ({ text: named(idea.fromFile, `${n(idea.widthCm, 1)} × ${n(idea.heightCm, 1)}`), widthCm: idea.widthCm, heightCm: idea.heightCm }));
  }
  // one number to fill: the box above the buttons says what it is. A width is offered once.
  const widths = new Set<number>();
  return ideas
    .filter((idea) => !widths.has(idea.widthCm) && widths.add(idea.widthCm))
    .map((idea) => ({ text: named(idea.fromFile, n(idea.widthCm, 1)), widthCm: idea.widthCm }));
}

/** What to tell the customer when the picture has too few pixels for the size typed. '' = nothing. */
function cautionFor({ shape, picture, widthCm, heightCm, cut }: SizeNow): string {
  if (!picture) return '';
  // a label cut along the picture: the whole picture at the size the cut line gave it
  const printed = shape === 'free' ? cut?.art : { widthCm, heightCm: shape === 'circle' ? widthCm : heightCm };
  if (!printed || !(printed.widthCm > 0) || !(printed.heightCm > 0)) return '';
  const dpi = printedDpi(picture.pixels, printed);
  if (dpi >= LOW_DPI) return '';
  // the same label, made smaller until the picture is fine enough
  const share = dpi / LOW_DPI;
  const down = (cm: number) => Math.floor(cm * share * 10) / 10;
  const sides = shape === 'rect' ? [down(widthCm), down(heightCm)] : [down(widthCm)];
  const limit =
    shape === 'rect' ? `ควรใช้ขนาดไม่เกิน ${n(sides[0], 1)} × ${n(sides[1], 1)} ซม.`
    : shape === 'circle' ? `ควรใช้เส้นผ่านศูนย์กลางไม่เกิน ${n(sides[0], 1)} ซม.`
    : `ควรให้ลายกว้างไม่เกิน ${n(sides[0], 1)} ซม.`;
  const advice = sides.every((cm) => cm >= ADVICE_MIN_CM) ? `${limit} หรือเปลี่ยนเป็นไฟล์ที่ละเอียดกว่านี้` : 'ควรเปลี่ยนเป็นไฟล์ที่ละเอียดกว่านี้';
  return `รูปนี้ละเอียดไม่พอสำหรับขนาดนี้ (ประมาณ ${n(Math.round(dpi))} dpi) งานพิมพ์อาจแตกไม่คม ${advice}`;
}

export function setUpSizeHelp(step: HTMLElement): SizeHelp {
  const part = (name: string) => step.querySelector<HTMLElement>(`[data-size-${name}]`)!;
  const box = (name: string) => step.querySelector<HTMLInputElement>(`[name="${name}"]`)!;
  /** The buttons on the page, and what they were made from */
  let made: { key: string; buttons: { offer: Offer; button: HTMLButtonElement }[] } = { key: '', buttons: [] };

  const pick = (offer: Offer) => {
    box('w').value = String(offer.widthCm);
    if (offer.heightCm !== undefined) box('h').value = String(offer.heightCm);
    // as if the customer had typed it: the page works the order out again
    box('w').dispatchEvent(new Event('input', { bubbles: true }));
  };

  return {
    update(now) {
      const offers = offersFor(now);
      const key = offers.map((offer) => `${offer.text}|${offer.widthCm}|${offer.heightCm ?? ''}`).join('\n');
      // the buttons are made again only when the sizes change, so one that was pressed with the keyboard keeps its place
      if (key !== made.key) {
        const buttons = offers.map((offer) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'press';
          button.textContent = offer.text;
          button.addEventListener('click', () => pick(offer));
          return { offer, button };
        });
        part('list').replaceChildren(...buttons.map(({ button }) => button));
        made = { key, buttons };
      }
      for (const { offer, button } of made.buttons) {
        const chosen = same(now.widthCm, offer.widthCm) && (offer.heightCm === undefined || same(now.heightCm, offer.heightCm));
        button.setAttribute('aria-pressed', String(chosen));
      }
      part('ideas').hidden = offers.length === 0;

      const caution = cautionFor(now);
      part('caution').hidden = !caution;
      part('caution').textContent = caution;
    },
  };
}
