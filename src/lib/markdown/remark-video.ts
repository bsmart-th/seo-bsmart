// Turns a line that is only a video into a player. The admin's video buttons write these lines:
//   ![caption](@assets/uploads/clip.mp4)          → <video>, file published at /media/clip.mp4
//   https://youtu.be/ID  or  [caption](YouTube URL) → YouTube thumbnail that becomes the player on click
// Runs before Astro collects Markdown images, so a video is never treated as a broken image.
import type { Html, Paragraph, Parent, Root } from 'mdast';

const UPLOAD_PREFIX = '@assets/uploads/';
const VIDEO_FILE = /^[\w.-]+\.(mp4|webm)$/i;
const YOUTUBE_ID = /^[\w-]{11}$/;

/** "@assets/uploads/clip.mp4" → "clip.mp4"; anything else → null */
export function uploadedVideoFile(src: string): string | null {
  if (!src.startsWith(UPLOAD_PREFIX)) return null;
  const file = src.slice(UPLOAD_PREFIX.length);
  return VIDEO_FILE.test(file) ? file : null;
}

export const mediaUrl = (file: string) => `/media/${file}`;

/** Every uploaded video a Markdown body plays, e.g. ["clip.mp4"] */
export function uploadedVideoFiles(markdown: string): string[] {
  return [...markdown.matchAll(/!\[[^\]]*\]\((@assets\/uploads\/[^)\s]+)\)/g)]
    .map((m) => uploadedVideoFile(m[1]))
    .filter((file): file is string => file !== null);
}

/** YouTube video id and whether it is a vertical Short; null when the URL is not a YouTube video */
export function youtubeVideo(url: string): { id: string; short: boolean } | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^(www|m)\./, '');
  const path = u.pathname.split('/').filter(Boolean);
  let id: string | undefined;
  if (host === 'youtu.be') id = path[0];
  else if (host === 'youtube.com' && path[0] === 'watch') id = u.searchParams.get('v') ?? undefined;
  else if (host === 'youtube.com' && ['shorts', 'embed', 'live'].includes(path[0])) id = path[1];
  return id && YOUTUBE_ID.test(id) ? { id, short: path[0] === 'shorts' } : null;
}

/** True when the Markdown has a video line (used for the "วิดีโอ" badge on post cards) */
export function hasVideo(markdown: string): boolean {
  if (uploadedVideoFiles(markdown).length > 0) return true;
  return markdown.split('\n').some((line) => {
    const url = line.trim().match(/^(?:\[[^\]]*\]\()?(https?:\/\/\S+?)\)?$/)?.[1];
    return url !== undefined && youtubeVideo(url) !== null;
  });
}

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);

const caption = (text: string) => (text ? `<figcaption>${escapeHtml(text)}</figcaption>` : '');

function videoHtml(file: string, alt: string): string {
  const label = alt ? ` aria-label="${escapeHtml(alt)}"` : '';
  // "#t=0.1" makes iPhones show the first frame instead of a blank box before playing
  return `<figure class="post-video"><video src="${mediaUrl(file)}#t=0.1" controls playsinline preload="metadata"${label}></video>${caption(alt)}</figure>`;
}

function youtubeHtml(id: string, short: boolean, text: string): string {
  const alt = escapeHtml(text || 'ดูวิดีโอบน YouTube');
  return (
    `<figure class="post-video youtube${short ? ' short' : ''}">` +
    `<a class="yt" href="https://www.youtube.com/watch?v=${id}" data-youtube="${id}" target="_blank" rel="noopener">` +
    `<img src="https://i.ytimg.com/vi/${id}/hqdefault.jpg" alt="${alt}" loading="lazy" width="480" height="360" />` +
    `<span class="play" aria-hidden="true"></span></a>${caption(text)}</figure>`
  );
}

/** The player for a paragraph that holds nothing but one video, or null */
function playerFor(paragraph: Paragraph): string | null {
  const [only, ...rest] = paragraph.children;
  if (!only || rest.length > 0) return null;
  if (only.type === 'image') {
    const file = uploadedVideoFile(only.url);
    return file ? videoHtml(file, only.alt ?? '') : null;
  }
  if (only.type === 'link') {
    const video = youtubeVideo(only.url);
    if (!video) return null;
    const text = only.children.map((c) => ('value' in c ? c.value : '')).join('').trim();
    return youtubeHtml(video.id, video.short, text === only.url ? '' : text);
  }
  return null;
}

function walk(node: Parent): void {
  node.children.forEach((child, i) => {
    if (child.type === 'paragraph') {
      const html = playerFor(child);
      if (html) node.children[i] = { type: 'html', value: html } satisfies Html;
    } else if ('children' in child) {
      walk(child);
    }
  });
}

export default function remarkVideo() {
  return (tree: Root) => walk(tree);
}
