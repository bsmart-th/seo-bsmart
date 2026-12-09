// How the material looks in the sheet drawing (preview.ts). Every material is drawn as a plain white sheet,
// except kraft, which is drawn as brown paper. It is a drawing, not a photo: it shows the character of the
// paper, not its exact colour.
import type { Finish } from './catalog';

export interface FinishLook {
  /** Filters the other parts refer to */
  defs: string;
  /** The sheet, drawn first */
  ground: string;
  /** true = the print darkens the paper and white is not printed, so the paper shows where the picture is white or empty */
  soaksIn: boolean;
  /** Colour of the cut line */
  line: string;
}

/**
 * W, H = the sheet in 0.1 mm. `id` makes an id for this drawing, so two drawings on one page do not share ids.
 */
export function finishLook(finish: Finish, W: number, H: number, id: (name: string) => string): FinishLook {
  const area = `width="${W}" height="${H}"`;
  if (finish !== 'kraft') return { defs: '', ground: `<rect ${area} fill="#fff"/>`, soaksIn: false, line: '#A55700' };

  // brown paper with darker fibres: noise stretched sideways, shown only where it is dense
  const grain = id('label-grain');
  return {
    defs:
      `<filter id="${grain}" x="0" y="0" width="100%" height="100%">` +
      `<feTurbulence type="fractalNoise" baseFrequency=".012 .05" numOctaves="3" seed="7"/>` +
      `<feColorMatrix values="0 0 0 0 .36  0 0 0 0 .24  0 0 0 0 .12  0 0 0 1.5 -.62"/>` +
      `<feComposite operator="in" in2="SourceGraphic"/></filter>`,
    ground: `<rect ${area} fill="#C9A679"/><rect ${area} filter="url(#${grain})" opacity=".55"/>`,
    soaksIn: true,
    line: '#6B4520',
  };
}
