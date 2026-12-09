import type { ImageMetadata } from 'astro';
import { getCollection, type CollectionEntry } from 'astro:content';
import { getCategory, getServicesByCategory, serviceUrl, type Service } from './services';
import { getHome } from './settings';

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

/** The photo that stands for a service on the home page: the shop's own pick (home.yml, featuredWork), or its cover. */
export async function getHomeCover(service: Service): Promise<ImageMetadata> {
  const pick = (await getHome()).featuredWork.find((work) => work.service.id === service.id);
  return pick?.image ?? getServiceCover(service);
}

/** One kind of work on the work page: a service, or a job that belongs to no service */
export interface WallKind {
  id: string;
  label: string;
  /** A category id, or OTHER_WORK */
  category: string;
  count: number;
  /** The service page; jobs without a service have none */
  href?: string;
}

export interface WallPhoto extends WorkImage {
  alt: string;
  /** WallKind.id */
  kind: string;
  label: string;
  category: string;
}

export interface WorkWall {
  categories: { id: string; name: string }[];
  kinds: WallKind[];
  photos: WallPhoto[];
}

/** Category of the jobs that belong to no service (the old site's "ป้ายอื่นๆ") */
export const OTHER_WORK = 'others';

/**
 * Every published photo for the work page, in the order it is shown: first the photos the shop picked for
 * the home page (home.yml, featuredWork), then one photo of each kind in turn, so that any screenful mixes the kinds.
 */
export async function getWorkWall(): Promise<WorkWall> {
  const [groups, work, home] = await Promise.all([getServicesByCategory(), getPublishedWork(), getHome()]);
  const kinds: WallKind[] = [];
  /** the photos of each kind, in the same order as `kinds` */
  const rows: WallPhoto[][] = [];
  const add = (kind: Omit<WallKind, 'count'>, images: WorkImage[]) => {
    if (images.length === 0) return;
    kinds.push({ ...kind, count: images.length });
    rows.push(
      images.map((image, i) => ({
        ...image,
        alt: image.alt || `${kind.label} ผลงานบี-สมาร์ท ภาพที่ ${i + 1}`,
        kind: kind.id,
        label: kind.label,
        category: kind.category,
      })),
    );
  };

  for (const { category, services } of groups) {
    for (const service of services) {
      const images = work.filter((item) => item.data.service?.id === service.id).flatMap((item) => item.data.images);
      add({ id: service.id, label: service.data.name, category: category.id, href: serviceUrl(service.id) }, images);
    }
  }
  for (const item of work.filter((item) => !item.data.service)) {
    add({ id: `work-${item.id}`, label: item.data.title ?? 'งานอื่นๆ', category: OTHER_WORK }, item.data.images);
  }

  const all = rows.flat();
  const picked = new Set<WallPhoto>();
  for (const pick of home.featuredWork) {
    const photo = all.find((p) => p.image.src === pick.image.src);
    if (photo) picked.add(photo);
  }
  const rest: WallPhoto[] = [];
  const longest = Math.max(0, ...rows.map((row) => row.length));
  for (let turn = 0; turn < longest; turn++) {
    for (const row of rows) if (row[turn] && !picked.has(row[turn])) rest.push(row[turn]);
  }

  const used = new Set(kinds.map((kind) => kind.category));
  const categories = groups.filter(({ category }) => used.has(category.id)).map(({ category }) => ({ id: category.id, name: category.data.name }));
  if (used.has(OTHER_WORK)) categories.push({ id: OTHER_WORK, name: 'งานอื่นๆ' });
  return { categories, kinds, photos: [...picked, ...rest] };
}
