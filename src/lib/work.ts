import type { ImageMetadata } from 'astro';
import { getCollection, type CollectionEntry } from 'astro:content';
import { getCategory, getServices, type Service } from './services';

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

/** Up to `limit` photos for a category: the newest photo of each of its services, in service order. */
export async function getCategoryPhotos(categoryId: string, limit: number): Promise<WorkImage[]> {
  const services = (await getServices()).filter((service) => service.data.category.id === categoryId);
  const newest = await Promise.all(services.map(async (service) => (await getWorkImages(service.id))[0]));
  return newest.filter((photo): photo is WorkImage => photo !== undefined).slice(0, limit);
}
