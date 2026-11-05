import { getCollection, type CollectionEntry } from 'astro:content';
import { hasVideo } from './markdown/remark-video';

export type Post = CollectionEntry<'blog'>;
export type PostType = Post['data']['type'];

export const POST_TYPE_LABEL: Record<PostType, string> = { case: 'ผลงานลูกค้า', guide: 'ความรู้' };

export const postUrl = (slug: string) => `/blog/${slug}/`;

/** A post is live unless it is a draft, or a client job the client hasn't agreed to show yet. */
export const isLive = (post: Post) => !post.data.draft && (post.data.type !== 'case' || post.data.clientConsent);

/**
 * Posts to build, newest first: only live ones on the real site. `npm run dev` shows the rest too
 * (marked "ยังไม่เผยแพร่"), so they can be checked before they go live.
 */
export async function getPublishedPosts(): Promise<Post[]> {
  const posts = await getCollection('blog', (post) => import.meta.env.DEV || isLive(post));
  return posts.sort((a, b) => b.data.date.getTime() - a.data.date.getTime() || a.id.localeCompare(b.id));
}

/** Published posts about one service, newest first. */
export async function getPostsForService(serviceId: string): Promise<Post[]> {
  return (await getPublishedPosts()).filter((post) => post.data.services.some((s) => s.id === serviceId));
}

/** True when the post plays a video (an uploaded clip or a YouTube link) */
export const postHasVideo = (post: Post) => hasVideo(post.body ?? '');

const thaiDate = new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Bangkok' });

/** "5 พฤศจิกายน 2569" */
export const formatThaiDate = (date: Date) => thaiDate.format(date);
