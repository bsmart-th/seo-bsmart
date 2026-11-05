// Videos uploaded from the admin live in src/assets/uploads and are written as "@assets/uploads/<file>".
// Vite turns each one into a hashed URL under /_astro/, so browsers can cache it for a long time.
import { statSync } from 'node:fs';

const videoUrls = import.meta.glob<string>('/src/assets/uploads/*.{mp4,webm}', {
  eager: true,
  query: '?url',
  import: 'default',
});

/** Largest video allowed on the site. A bigger file fails the build instead of slowing the live site down. */
export const MAX_VIDEO_BYTES = 15 * 1024 * 1024;

/** Fails the build when a video ("@assets/uploads/clip.mp4") is bigger than MAX_VIDEO_BYTES. */
export function checkVideoSize(value: string): void {
  const size = statSync(value.replace('@assets/', './src/assets/')).size;
  if (size > MAX_VIDEO_BYTES) {
    throw new Error(
      `วิดีโอ ${value} ใหญ่ ${(size / 1048576).toFixed(1)} MB เกินขีดจำกัด ${MAX_VIDEO_BYTES / 1048576} MB ` +
        'ให้ตัดเหลือ 10–20 วินาทีก่อนอัป (ดู docs/admin-setup.md หัวข้อวิดีโอ)',
    );
  }
}

/** Public URL for a video value from the content files. */
export function videoUrl(value: string): string {
  if (!value.startsWith('@assets/')) return value; // already a public path, e.g. "/videos/hero.mp4"
  const url = videoUrls[value.replace('@assets/', '/src/assets/')];
  if (!url) throw new Error(`ไม่พบไฟล์วิดีโอ ${value}`);
  checkVideoSize(value);
  return url;
}
