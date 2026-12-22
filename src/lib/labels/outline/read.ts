// Opens a picture file in the browser: its pixels for trace.ts, a small copy to show on the page, and what the
// file says about its own size (for the sizes offered in step 3, suggest.ts).
import { fileDensity } from '../density';
import type { Pixels } from '../suggest';
import type { ImageLike } from './trace';

/** The picture is shrunk until its longer side is at most this: quick to read, and fine enough for a price */
const MAX_SIDE = 600;

export interface ReadPicture {
  /** The shrunk picture */
  data: ImageLike;
  /** The size of the file's own picture, before it was shrunk */
  pixels: Pixels;
  /** Pixels in one centimetre of print as the file says (density.ts). null = the file does not say. */
  perCm: number | null;
  /** The shrunk picture as a local address for <image>. The caller frees it with URL.revokeObjectURL. */
  url: string;
}

export async function readPicture(file: File): Promise<ReadPicture> {
  const perCm = await fileDensity(file);
  return new Promise((resolve, reject) => {
    const source = URL.createObjectURL(file);
    const picture = new Image();
    picture.onload = () => {
      URL.revokeObjectURL(source);
      const scale = Math.min(1, MAX_SIDE / Math.max(picture.naturalWidth, picture.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(picture.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(picture.naturalHeight * scale));
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) return reject(new Error('no canvas'));
      context.drawImage(picture, 0, 0, canvas.width, canvas.height);
      const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => {
        if (!blob) return reject(new Error('no copy'));
        resolve({
          data: { width: canvas.width, height: canvas.height, data },
          pixels: { width: picture.naturalWidth, height: picture.naturalHeight },
          perCm,
          url: URL.createObjectURL(blob),
        });
      });
    };
    picture.onerror = () => {
      URL.revokeObjectURL(source);
      reject(new Error('not a picture'));
    };
    picture.src = source;
  });
}
