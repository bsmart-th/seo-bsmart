// Reads and writes the content files under src/content (YAML, or Markdown with YAML front matter).
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import type { CollectionDef, Data, Entry, SingletonDef } from '../schema/types';

const FRONT_MATTER = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/;
const extension = (format: 'yaml' | 'markdown') => (format === 'yaml' ? '.yml' : '.md');

/** Dates come back from YAML as Date objects or strings; the forms use "YYYY-MM-DD" */
function normalize(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (Array.isArray(value)) return value.map(normalize);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, normalize(v)]));
  return value;
}

/** Drops empty values so optional fields are simply absent from the file */
function prune(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(prune).filter((v) => v !== undefined);
  if (value && typeof value === 'object') {
    const entries = Object.entries(value).map(([k, v]) => [k, prune(v)] as const).filter(([, v]) => v !== undefined);
    return Object.fromEntries(entries);
  }
  if (typeof value === 'string') return value.trim() === '' ? undefined : value.replace(/\r\n/g, '\n');
  return value === null ? undefined : value;
}

function parseFile(text: string, format: 'yaml' | 'markdown'): Data {
  if (format === 'yaml') return normalize(parse(text) ?? {}) as Data;
  const match = text.match(FRONT_MATTER);
  if (!match) return { body: text };
  return { ...(normalize(parse(match[1]) ?? {}) as Data), body: match[2].replace(/^\n+/, '').trimEnd() };
}

function formatFile(data: Data, format: 'yaml' | 'markdown'): string {
  const { body, ...rest } = (prune(data) ?? {}) as Data;
  const yaml = stringify(rest, { lineWidth: 0 });
  return format === 'yaml' ? yaml : `---\n${yaml}---\n\n${String(body ?? '').trim()}\n`;
}

export class Store {
  constructor(private root: string) {}

  private entryPath(def: CollectionDef, id: string) {
    return join(this.root, def.dir, id + extension(def.format));
  }

  async list(def: CollectionDef): Promise<Entry[]> {
    const ext = extension(def.format);
    const files = (await readdir(join(this.root, def.dir))).filter((f) => f.endsWith(ext)).sort();
    return Promise.all(files.map((f) => this.read(def, f.slice(0, -ext.length)) as Promise<Entry>));
  }

  async read(def: CollectionDef, id: string): Promise<Entry | null> {
    const path = this.entryPath(def, id);
    if (!existsSync(path)) return null;
    return { id, data: parseFile(await readFile(path, 'utf8'), def.format) };
  }

  exists(def: CollectionDef, id: string) {
    return existsSync(this.entryPath(def, id));
  }

  async write(def: CollectionDef, id: string, data: Data): Promise<void> {
    await mkdir(join(this.root, def.dir), { recursive: true });
    await writeFile(this.entryPath(def, id), formatFile(data, def.format));
  }

  async remove(def: CollectionDef, id: string): Promise<void> {
    await unlink(this.entryPath(def, id));
  }

  async readSingleton(def: SingletonDef): Promise<Data> {
    const path = join(this.root, def.file);
    return existsSync(path) ? parseFile(await readFile(path, 'utf8'), def.format) : {};
  }

  async writeSingleton(def: SingletonDef, data: Data): Promise<void> {
    await writeFile(join(this.root, def.file), formatFile(data, def.format));
  }
}
