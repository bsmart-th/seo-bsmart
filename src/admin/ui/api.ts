// Calls to the admin API (src/admin/server/api.ts).
import type { Data, Entry } from '../schema/types';
import type { PublishState } from '../server/publish';

export class ApiError extends Error {
  constructor(message: string, public errors?: Record<string, string>) {
    super(message);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    // Every API URL ends with "/" (the site uses trailingSlash: 'always')
    const [route, query] = path.split('?');
    response = await fetch(`/admin-api${route}/${query ? `?${query}` : ''}`, { ...init, headers: { 'X-Bsmart-Admin': '1', ...init.headers } });
  } catch {
    throw new ApiError('ติดต่อหลังบ้านไม่ได้ ตรวจว่า npm run dev ยังรันอยู่');
  }
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(body.message ?? `เกิดข้อผิดพลาด (${response.status})`, body.errors);
  return body as T;
}

const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } });

export type Pending = { changed: number; unpushed: number; branch: string };

export const api = {
  list: (collection: string) => request<Entry[]>(`/collections/${collection}`),
  read: (collection: string, id: string) => request<Entry>(`/collections/${collection}/${id}`),
  create: (collection: string, id: string | undefined, data: Data) => request<{ id: string }>(`/collections/${collection}`, json('POST', { id, data })),
  update: (collection: string, id: string, data: Data) => request<{ id: string }>(`/collections/${collection}/${id}`, json('PUT', { data })),
  reorder: (collection: string, order: string[]) => request<{ order: string[] }>(`/collections/${collection}`, json('PUT', { order })),
  remove: (collection: string, id: string) => request<{ id: string }>(`/collections/${collection}/${id}`, { method: 'DELETE' }),
  readSingleton: (name: string) => request<Entry>(`/singletons/${name}`),
  updateSingleton: (name: string, data: Data) => request<{ id: string }>(`/singletons/${name}`, json('PUT', { data })),
  media: () => request<{ value: string; name: string }[]>('/media'),
  upload: (file: File, kind: 'image' | 'video') =>
    request<{ value: string }>(`/upload?kind=${kind}&name=${encodeURIComponent(file.name)}`, { method: 'POST', body: file }),
  publishState: () => request<PublishState & { pending: Pending }>('/publish'),
  publish: () => request<PublishState>('/publish', { method: 'POST' }),
};

/** Preview of an "@assets/uploads/x.webp" value */
export const thumbUrl = (value: string) => `/admin-api/thumb/?file=${encodeURIComponent(value.replace('@assets/uploads/', ''))}`;
/** The uploaded file itself, served by the dev server */
export const fileUrl = (value: string) => value.replace('@assets/', '/src/assets/');
