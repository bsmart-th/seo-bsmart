// Videos placed in blog posts (from the admin's "ไฟล์วิดีโอ" button) are published at /media/<file>,
// the fixed path remark-video.ts writes. Only videos used by a published post are copied.
import type { APIRoute, GetStaticPaths } from 'astro';
import { existsSync, readFileSync } from 'node:fs';
import { getPublishedPosts } from '../../lib/blog';
import { checkVideoSize } from '../../lib/media';
import { uploadedVideoFiles } from '../../lib/markdown/remark-video';

export const getStaticPaths = (async () => {
  const files = new Set((await getPublishedPosts()).flatMap((post) => uploadedVideoFiles(post.body ?? '')));
  return [...files].map((file) => ({ params: { file } }));
}) satisfies GetStaticPaths;

export const GET: APIRoute = ({ params }) => {
  const value = `@assets/uploads/${params.file}`;
  const path = `./src/assets/uploads/${params.file}`;
  if (!existsSync(path)) throw new Error(`ไม่พบไฟล์วิดีโอ ${value} ที่ใส่ไว้ในบทความ`);
  checkVideoSize(value);
  const type = params.file?.endsWith('.webm') ? 'video/webm' : 'video/mp4';
  return new Response(readFileSync(path), { headers: { 'Content-Type': type } });
};
