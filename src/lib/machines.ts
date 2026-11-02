import { getCollection, type CollectionEntry } from 'astro:content';

export type Machine = CollectionEntry<'machines'>;

export async function getMachines(): Promise<Machine[]> {
  return (await getCollection('machines')).sort((a, b) => a.data.order - b.data.order);
}
