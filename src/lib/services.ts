import { getCollection, getEntry, type CollectionEntry } from 'astro:content';
import { LABEL_ORDER_URL } from './labels/catalog';

export type Service = CollectionEntry<'services'>;
export type Category = CollectionEntry<'categories'>;

export async function getCategories(): Promise<Category[]> {
  return (await getCollection('categories')).sort((a, b) => a.data.order - b.data.order);
}

export async function getCategory(id: string): Promise<Category> {
  const category = await getEntry('categories', id);
  if (!category) throw new Error(`Unknown category: ${id}`);
  return category;
}

/** All services, ordered by category and then by `order`. */
export async function getServices(): Promise<Service[]> {
  const [categories, services] = await Promise.all([getCategories(), getCollection('services')]);
  const rank = (id: string) => categories.findIndex((c) => c.id === id);
  return services.sort((a, b) => rank(a.data.category.id) - rank(b.data.category.id) || a.data.order - b.data.order);
}

export async function getServicesByCategory(): Promise<{ category: Category; services: Service[] }[]> {
  const [categories, services] = await Promise.all([getCategories(), getServices()]);
  return categories.map((category) => ({
    category,
    services: services.filter((s) => s.data.category.id === category.id),
  }));
}

/** The services a customer can order on the site, and the page each is ordered on */
export const ORDER_ONLINE: Record<string, string> = { 'labels-stickers': LABEL_ORDER_URL };

// Categories and services share the /services/ URL space; [slug].astro checks they don't collide.
export const serviceUrl = (slug: string) => `/services/${slug}/`;
export const categoryUrl = serviceUrl;
