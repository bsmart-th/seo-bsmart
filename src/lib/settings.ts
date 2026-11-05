import { getEntry, type CollectionEntry } from 'astro:content';

export type Site = CollectionEntry<'site'>['data'];
export type Home = CollectionEntry<'home'>['data'];

/** Shop details from src/content/settings/site.yml */
export async function getSite(): Promise<Site> {
  const entry = await getEntry('site', 'site');
  if (!entry) throw new Error('Missing src/content/settings/site.yml');
  return entry.data;
}

/** Home page settings from src/content/settings/home.yml */
export async function getHome(): Promise<Home> {
  const entry = await getEntry('home', 'home');
  if (!entry) throw new Error('Missing src/content/settings/home.yml');
  return entry.data;
}

/** The /how-to-order/ page from src/content/settings/how-to-order.md (the entry, so its Markdown can be rendered) */
export async function getOrderPage(): Promise<CollectionEntry<'orderPage'>> {
  const entry = await getEntry('orderPage', 'how-to-order');
  if (!entry) throw new Error('Missing src/content/settings/how-to-order.md');
  return entry;
}

/** "080-419-4562" → "tel:+66804194562" */
export const telHref = (number: string) => `tel:+66${number.replace(/\D/g, '').replace(/^0/, '')}`;

export const addressLines = (site: Site) => [
  `${site.address.street} ${site.address.subdistrict}`,
  `${site.address.district} จังหวัด${site.address.province} ${site.address.postalCode}`,
];

export const mapEmbedUrl = (site: Site) =>
  `https://www.google.com/maps?q=${encodeURIComponent(`${site.nameTh} ${site.address.street} ${site.address.province}`)}&output=embed`;
