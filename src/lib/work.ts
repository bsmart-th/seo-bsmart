import type { ImageMetadata } from 'astro';
import { getCollection, type CollectionEntry } from 'astro:content';
import { getCategory, type Service } from './services';

export type WorkItem = CollectionEntry<'work'>;
export interface WorkImage {
  image: ImageMetadata;
  alt?: string;
}

/** Published portfolio items, newest first. Drafts stay hidden until approved in the admin. */
export async function getPublishedWork(): Promise<WorkItem[]> {
  const items = await getCollection('work', (item) => !item.data.draft);
  return items.sort((a, b) => b.data.date.getTime() - a.data.date.getTime() || a.id.localeCompare(b.id));
}

/** Every published photo for one service, newest job first. */
export async function getWorkImages(serviceId: string): Promise<WorkImage[]> {
  return (await getPublishedWork()).filter((item) => item.data.service?.id === serviceId).flatMap((item) => item.data.images);
}

/** Card image for a service: its newest photo, or the category cover if it has none yet. */
export async function getServiceCover(service: Service): Promise<ImageMetadata> {
  const [first] = await getWorkImages(service.id);
  return first?.image ?? (await getCategory(service.data.category.id)).data.cover;
}
