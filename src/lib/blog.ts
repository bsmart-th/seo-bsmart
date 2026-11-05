import { getCollection, type CollectionEntry } from 'astro:content';

export type Post = CollectionEntry<'blog'>;

export const postUrl = (slug: string) => `/blog/${slug}/`;

/** Published posts, newest first. Drafts stay hidden until unticked in the admin. */
export async function getPublishedPosts(): Promise<Post[]> {
  const posts = await getCollection('blog', (post) => !post.data.draft);
  return posts.sort((a, b) => b.data.date.getTime() - a.data.date.getTime() || a.id.localeCompare(b.id));
}

/** Published posts about one service, newest first. */
export async function getPostsForService(serviceId: string): Promise<Post[]> {
  return (await getPublishedPosts()).filter((post) => post.data.services.some((s) => s.id === serviceId));
}

const thaiDate = new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Bangkok' });

/** "5 พฤศจิกายน 2569" */
export const formatThaiDate = (date: Date) => thaiDate.format(date);
