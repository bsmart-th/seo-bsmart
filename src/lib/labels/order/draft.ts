// Keeps the order form while the customer is away at LINE's login page, and puts it back when LINE sends them
// here again. Files are kept too, so nothing has to be attached twice. The copy lives in the customer's own
// browser. It is deleted when the order is in or when the customer opens the page for a new order, and it is
// ignored when it is older than half an hour.

export type Fields = Record<string, string | boolean>;

export interface Draft {
  fields: Fields;
  /** Artwork files attached by hand in step 5 */
  files: File[];
  /** Example pictures of step 5 */
  examples: File[];
  /** The picture chosen in step 2 */
  picture: File | null;
  /** The browser could not keep the files: the customer has to attach them again */
  filesLost: boolean;
  savedAt: number;
}

// Not sessionStorage: on a phone the LINE app can bring the customer back in a new tab.
// 'db' = the draft is in IndexedDB. Anything else is the draft itself as text, without its files.
const WAITING = 'label-order-draft';

/** A file as it is kept: its bytes, because Safari's private windows refuse a File in IndexedDB */
interface KeptFile {
  name: string;
  type: string;
  lastModified: number;
  bytes: ArrayBuffer;
}
type KeptDraft = Omit<Draft, 'files' | 'examples' | 'picture'> & { files: KeptFile[]; examples: KeptFile[]; picture: KeptFile | null };

const pack = async (file: File): Promise<KeptFile> => ({ name: file.name, type: file.type, lastModified: file.lastModified, bytes: await file.arrayBuffer() });
const unpack = ({ name, type, lastModified, bytes }: KeptFile) => new File([bytes], name, { type, lastModified });
const DB = 'label-order';
const STORE = 'draft';
const KEY = 'waiting';
const MAX_AGE_MS = 30 * 60 * 1000;

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function inStore<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = work(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

/** Every named field of the form except the file boxes */
export function readFields(form: HTMLFormElement): Fields {
  const fields: Fields = {};
  for (const field of form.elements) {
    if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) || !field.name) continue;
    if (field instanceof HTMLInputElement && field.type === 'file') continue;
    if (field instanceof HTMLInputElement && field.type === 'checkbox') fields[field.name] = field.checked;
    else if (!(field instanceof HTMLInputElement && field.type === 'radio') || field.checked) fields[field.name] = field.value;
  }
  return fields;
}

export function fillFields(form: HTMLFormElement, fields: Fields): void {
  for (const [name, value] of Object.entries(fields)) {
    // an <input>, a <textarea> or a group of radio buttons
    const field = form.elements.namedItem(name);
    if (!field) continue;
    if (field instanceof HTMLInputElement && field.type === 'checkbox') field.checked = value === true;
    else if (typeof value === 'string') (field as HTMLInputElement | RadioNodeList).value = value;
  }
}

export async function keepDraft(draft: Omit<Draft, 'filesLost' | 'savedAt'>): Promise<void> {
  const savedAt = Date.now();
  try {
    // the files are read before the store is opened: IndexedDB closes a transaction that is left waiting
    const kept: KeptDraft = {
      fields: draft.fields,
      files: await Promise.all(draft.files.map(pack)),
      examples: await Promise.all(draft.examples.map(pack)),
      picture: draft.picture && (await pack(draft.picture)),
      filesLost: false,
      savedAt,
    };
    await inStore('readwrite', (store) => store.put(kept, KEY));
    localStorage.setItem(WAITING, 'db');
  } catch {
    // no room for the files, or a browser that keeps none: what was typed is kept at least
    const filesLost = draft.files.length > 0 || draft.examples.length > 0 || draft.picture !== null;
    try {
      localStorage.setItem(WAITING, JSON.stringify({ fields: draft.fields, filesLost, savedAt }));
    } catch {
      // nothing can be kept in this browser: the customer fills the form in again after logging in
    }
  }
}

/** The draft that is waiting, or null. It stays where it is until dropDraft(). */
export async function readDraft(): Promise<Draft | null> {
  try {
    const waiting = localStorage.getItem(WAITING);
    if (!waiting) return null;
    const kept: KeptDraft | null =
      waiting === 'db'
        ? ((await inStore<KeptDraft | undefined>('readonly', (store) => store.get(KEY))) ?? null)
        : { files: [], examples: [], picture: null, ...(JSON.parse(waiting) as Pick<Draft, 'fields' | 'filesLost' | 'savedAt'>) };
    if (!kept || Date.now() - kept.savedAt >= MAX_AGE_MS) return null;
    return { ...kept, files: kept.files.map(unpack), examples: kept.examples.map(unpack), picture: kept.picture && unpack(kept.picture) };
  } catch {
    return null;
  }
}

/** Forgets the draft: the order is in, or the customer has started a new one */
export async function dropDraft(): Promise<void> {
  try {
    const waiting = localStorage.getItem(WAITING);
    if (!waiting) return;
    localStorage.removeItem(WAITING);
    if (waiting === 'db') await inStore('readwrite', (store) => store.delete(KEY));
  } catch {
    // a browser that keeps nothing has nothing to forget
  }
}
