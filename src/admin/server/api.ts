// The admin's API, served by the dev server at /admin-api/*. It only exists while `npm run dev` is running
// and only answers the same computer, so there is no login yet.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { getCollection, getSingleton, SLUG_MESSAGE, SLUG_RE } from '../schema/collections';
import type { CollectionDef, Data } from '../schema/types';
import { validate } from '../schema/validate';
import { Publisher } from './publish';
import { Store } from './store';
import { UploadError, Uploads } from './uploads';

const MAX_JSON_BYTES = 2 * 1024 * 1024;
const MAX_UPLOAD_BYTES = 60 * 1024 * 1024;
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;
/** Entry ids are file names: lower-case letters, digits and dashes */
const ID_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

class HttpError extends Error {
  constructor(public status: number, message: string, public errors?: Record<string, string>) {
    super(message);
  }
}

function readBody(req: IncomingMessage, limit: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > limit) {
        reject(new HttpError(413, 'ไฟล์ใหญ่เกินไป'));
        req.destroy();
      } else chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function readJson(req: IncomingMessage): Promise<Data> {
  try {
    return JSON.parse((await readBody(req, MAX_JSON_BYTES)).toString('utf8'));
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, 'ข้อมูลที่ส่งมาไม่ถูกต้อง');
  }
}

/** "20261120-143015": the file name of a new portfolio item */
const timestampId = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-');

export function createApi(root: string) {
  const store = new Store(root);
  const uploads = new Uploads(root);
  const publisher = new Publisher(root);

  const collection = (name: string): CollectionDef => {
    const def = getCollection(name);
    if (!def) throw new HttpError(404, 'ไม่พบส่วนนี้');
    return def;
  };
  const checked = (def: { fields: CollectionDef['fields'] }, body: Data): Data => {
    const data = (body.data ?? {}) as Data;
    const errors = validate(def.fields, data);
    if (Object.keys(errors).length > 0) throw new HttpError(422, 'ยังมีช่องที่ต้องแก้', errors);
    return data;
  };

  async function route(req: IncomingMessage, url: URL): Promise<unknown> {
    const method = req.method ?? 'GET';
    const [area, name, id] = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);

    if (area === 'collections' && name) {
      const def = collection(name);
      if (!id) {
        if (method === 'GET') return store.list(def);
        if (method === 'POST') {
          if (!def.create) throw new HttpError(403, `เพิ่ม${def.singular}จากหลังบ้านไม่ได้`);
          const body = await readJson(req);
          // A new entry of a drag-to-order collection goes to the end
          if (def.orderField && body.data && body.data[def.orderField] == null) {
            const last = Math.max(0, ...(await store.list(def)).map((e) => Number(e.data[def.orderField as string]) || 0));
            body.data[def.orderField] = last + 1;
          }
          const data = checked(def, body);
          let newId = String(body.id ?? '');
          if (def.create === 'timestamp') {
            // Two items saved in the same second get "-2", "-3"…
            const base = timestampId();
            newId = base;
            for (let n = 2; store.exists(def, newId); n++) newId = `${base}-${n}`;
          } else {
            if (!SLUG_RE.test(newId)) throw new HttpError(422, SLUG_MESSAGE, { _id: SLUG_MESSAGE });
            if (store.exists(def, newId)) throw new HttpError(422, 'ชื่อนี้ถูกใช้แล้ว', { _id: 'ชื่อนี้ถูกใช้แล้ว ลองชื่ออื่น' });
          }
          await store.write(def, newId, data);
          return { id: newId };
        }
        if (method === 'PUT') {
          // New order after dragging: { order: [id, id, …] }
          if (!def.orderField) throw new HttpError(403, 'ส่วนนี้จัดลำดับไม่ได้');
          const ids = (await readJson(req)).order;
          const entries = await store.list(def);
          if (!Array.isArray(ids) || ids.length !== entries.length || entries.some((e) => !ids.includes(e.id))) {
            throw new HttpError(409, 'รายการเปลี่ยนไประหว่างนั้น รีเฟรชหน้าแล้วจัดลำดับใหม่');
          }
          for (const entry of entries) {
            const position = ids.indexOf(entry.id) + 1;
            if (entry.data[def.orderField] !== position) await store.write(def, entry.id, { ...entry.data, [def.orderField]: position });
          }
          return { order: ids };
        }
      } else {
        if (!ID_RE.test(id)) throw new HttpError(400, 'ชื่อรายการไม่ถูกต้อง');
        if (method === 'GET') {
          const entry = await store.read(def, id);
          if (!entry) throw new HttpError(404, `ไม่พบ${def.singular}นี้`);
          return entry;
        }
        if (!store.exists(def, id)) throw new HttpError(404, `ไม่พบ${def.singular}นี้`);
        if (method === 'PUT') {
          await store.write(def, id, checked(def, await readJson(req)));
          return { id };
        }
        if (method === 'DELETE') {
          if (!def.canDelete) throw new HttpError(403, `ลบ${def.singular}จากหลังบ้านไม่ได้`);
          await store.remove(def, id);
          return { id };
        }
      }
    }

    if (area === 'singletons' && name) {
      const def = getSingleton(name);
      if (!def) throw new HttpError(404, 'ไม่พบส่วนนี้');
      if (method === 'GET') return { id: def.name, data: await store.readSingleton(def) };
      if (method === 'PUT') {
        await store.writeSingleton(def, checked(def, await readJson(req)));
        return { id: def.name };
      }
    }

    if (area === 'media' && method === 'GET') return uploads.listImages();

    if (area === 'upload' && method === 'POST') {
      const original = url.searchParams.get('name') ?? 'upload';
      const bytes = await readBody(req, MAX_UPLOAD_BYTES);
      const value = url.searchParams.get('kind') === 'video' ? await uploads.saveVideo(original, bytes) : await uploads.saveImage(original, bytes);
      return { value };
    }

    if (area === 'publish') {
      if (method === 'GET') return { ...publisher.state, pending: await publisher.pending() };
      if (method === 'POST') {
        if (!publisher.start()) throw new HttpError(409, 'กำลังเผยแพร่อยู่ รอให้เสร็จก่อน');
        return publisher.state;
      }
    }

    throw new HttpError(404, 'ไม่พบคำสั่งนี้');
  }

  /** Connect-style middleware mounted at /admin-api */
  return async function adminApi(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const send = (status: number, body: unknown) => {
      res.statusCode = status;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.end(JSON.stringify(body));
    };
    try {
      // Only this computer may use the API, and only pages served by this dev server may change anything:
      // another website cannot send the custom header without a cross-origin check, which is never granted.
      if (!LOCAL_HOST.test(req.headers.host ?? '')) throw new HttpError(403, 'หลังบ้านใช้ได้เฉพาะบนเครื่องนี้ (localhost)');
      if (req.method !== 'GET' && req.headers['x-bsmart-admin'] !== '1') throw new HttpError(403, 'คำขอไม่ถูกต้อง');

      const url = new URL(req.url ?? '/', 'http://localhost');
      if (req.method === 'GET' && url.pathname === '/thumb/') {
        const thumb = await uploads.thumb(url.searchParams.get('file') ?? '');
        if (!thumb) throw new HttpError(404, 'ไม่พบรูป');
        res.statusCode = 200;
        res.setHeader('Content-Type', 'image/webp');
        res.setHeader('Cache-Control', 'private, max-age=60');
        res.end(thumb);
        return;
      }
      send(200, await route(req, url));
    } catch (error) {
      if (error instanceof HttpError) send(error.status, { message: error.message, errors: error.errors });
      else if (error instanceof UploadError) send(422, { message: error.message });
      else {
        console.error('[admin]', error);
        send(500, { message: 'เกิดข้อผิดพลาดในหลังบ้าน ดูรายละเอียดในหน้าต่างที่รัน npm run dev' });
      }
    }
  };
}
