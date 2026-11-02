import { getCollection, type CollectionEntry } from 'astro:content';

export type Machine = CollectionEntry<'machines'>;

export async function getMachines(): Promise<Machine[]> {
  return (await getCollection('machines')).sort((a, b) => a.data.order - b.data.order);
}

/** "Flatbed Cutter · ZUND" */
export const machineLabel = (machine: Machine) =>
  machine.data.model ? `${machine.data.name} · ${machine.data.model}` : machine.data.name;
