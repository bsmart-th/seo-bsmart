// Photos and videos added from the admin go to src/assets/uploads and are written as "@assets/uploads/<file>".
// Photos are resized and saved as WebP, like the files already there; videos are kept as they are.
import { existsSync } from 'node:fs';
import { readdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';

const UPLOADS = 'src/assets/uploads';
export const UPLOAD_PREFIX = '@assets/uploads/';
const MAX_IMAGE_SIDE = 2000;
/** Same limit as src/lib/media.ts: a bigger video would fail the site build */
const MAX_VIDEO_BYTES = 15 * 1024 * 1024;
const FILE_RE = /^[\w.-]+$/;

export class UploadError extends Error {}

/** "ป้าย Shop (1).JPG" → "shop-1"; names with no Latin letters fall back to a timestamp */
function baseName(original: string): string {
  const base = original.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return base || `upload-${new Date().toISOString().slice(0, 19).replace(/\D/g, '')}`;
}

export class Uploads {
  private thumbs = new Map<string, Buffer>();

  constructor(private root: string) {}

  private dir() {
    return join(this.root, UPLOADS);
  }

  /** A file name that is not taken yet: "shop.webp", then "shop-2.webp"… */
  private freeName(base: string, ext: string): string {
    let name = `${base}.${ext}`;
    for (let n = 2; existsSync(join(this.dir(), name)); n++) name = `${base}-${n}.${ext}`;
    return name;
  }

  async saveImage(original: string, bytes: Buffer): Promise<string> {
    let webp: Buffer;
    try {
      webp = await sharp(bytes)
        .rotate() // apply the phone's orientation, then drop EXIF (which may hold GPS)
        .resize({ width: MAX_IMAGE_SIDE, height: MAX_IMAGE_SIDE, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer();
    } catch {
      throw new UploadError('ไฟล์นี้ไม่ใช่รูปที่ใช้ได้ ใช้ไฟล์ JPG, PNG หรือ WebP');
    }
    const name = this.freeName(baseName(original), 'webp');
    await writeFile(join(this.dir(), name), webp);
    return UPLOAD_PREFIX + name;
  }

  async saveVideo(original: string, bytes: Buffer): Promise<string> {
    const ext = original.toLowerCase().match(/\.(mp4|webm)$/)?.[1];
    if (!ext) throw new UploadError('ใช้ได้เฉพาะไฟล์วิดีโอ MP4 หรือ WebM');
    if (bytes.length > MAX_VIDEO_BYTES) {
      throw new UploadError(`วิดีโอใหญ่ ${(bytes.length / 1048576).toFixed(1)} MB เกิน 15 MB ให้ตัดเหลือ 10–20 วินาที หรือลง YouTube แล้วใส่ลิงก์แทน`);
    }
    const name = this.freeName(baseName(original), ext);
    await writeFile(join(this.dir(), name), bytes);
    return UPLOAD_PREFIX + name;
  }

  /** Every photo in the uploads folder, newest first */
  async listImages(): Promise<{ value: string; name: string; modified: number }[]> {
    const names = (await readdir(this.dir())).filter((f) => /\.(webp|png|jpe?g|svg|avif)$/i.test(f));
    const files = await Promise.all(names.map(async (name) => ({ value: UPLOAD_PREFIX + name, name, modified: (await stat(join(this.dir(), name))).mtimeMs })));
    return files.sort((a, b) => b.modified - a.modified);
  }

  /** Small preview of an uploaded photo for lists and pickers */
  async thumb(file: string): Promise<Buffer | null> {
    const path = join(this.dir(), file);
    if (!FILE_RE.test(file) || !existsSync(path)) return null;
    const key = `${file}:${(await stat(path)).mtimeMs}`;
    let thumb = this.thumbs.get(key);
    if (!thumb) {
      thumb = await sharp(path).resize({ width: 320, height: 320, fit: 'inside' }).webp({ quality: 70 }).toBuffer();
      this.thumbs.set(key, thumb);
    }
    return thumb;
  }
}
