// The ERP's customer API (its "line-portal" routes), called from the browser. The customer is known by their
// LINE ID token, sent in a header; there are no cookies. The ERP never answers with prices or stock.

const TOKEN_HEADER = 'x-line-id-token';

export interface Profile {
  displayName: string | null;
  registered: boolean;
  contactName: string | null;
  phone: string | null;
  companyName: string | null;
}

export interface LabelOptions {
  available: boolean;
  products: { itemId: string; name: string; options: { optionId: string; name: string }[] }[];
}

/** One label as the ERP's material calculator takes it. A size has at most 2 decimals. */
export interface ErpLabel {
  itemId: string;
  optionId: string;
  shape: 'RECT' | 'CIRCLE' | 'FREE';
  widthCm: number;
  heightCm: number;
  /** Labels, never sheets */
  quantity: number;
  /** The cut line of a label cut along the artwork (cm from the corner of the piece) */
  outline?: [number, number][];
}

export interface ErpRequest {
  jobType: 'LABEL';
  detail?: string;
  label: ErpLabel;
}

/** A request as the ERP shows it to the customer who sent it: no price, no internal note, no quotation number */
export interface PortalRequest {
  /** The request number, LR-… */
  code: string;
  status: 'NEW' | 'QUOTED' | 'CLOSED';
  /** The label as the ERP worked it out when the request came in. null on a request that is not a label. */
  label: {
    optionName: string;
    shape: 'RECT' | 'CIRCLE' | 'FREE';
    widthCm: number;
    heightCm: number;
    quantity: number;
    piecesPerSheet: number | null;
    sheetsTotal: number | null;
  } | null;
  fileCount: number;
  /** ISO date and time */
  createdAt: string;
  /** How far the order behind the request is (progress.ts). An ERP that does not tell leaves it out. */
  progress?: { stage: string } | null;
}

/** status 0 = the ERP could not be reached at all */
export class OrderError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

/** The ERP writes its refusals in Thai for the customer: one text, or a list of them */
function messageOf(payload: unknown): string {
  const message = payload && typeof payload === 'object' ? (payload as { message?: unknown }).message : undefined;
  const first = Array.isArray(message) ? message.find((m) => typeof m === 'string') : message;
  return typeof first === 'string' ? first.trim() : '';
}

export function erpClient(api: string) {
  const call = async <T>(path: string, token: string | null, init: RequestInit = {}): Promise<T> => {
    const headers = new Headers(init.headers);
    if (token) headers.set(TOKEN_HEADER, token);
    let response: Response;
    try {
      response = await fetch(`${api}/${path}`, { ...init, headers, cache: 'no-store', credentials: 'omit' });
    } catch {
      throw new OrderError(0, '');
    }
    const payload: unknown = await response.json().catch(() => null);
    if (!response.ok) throw new OrderError(response.status, messageOf(payload));
    return payload as T;
  };
  const json = (method: string, body: unknown): RequestInit => ({
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  return {
    /** Is the ERP taking orders from LINE accounts at all? Needs no login. */
    config: () => call<{ enabled: boolean }>('config', null),
    profile: (token: string) => call<Profile>('me', token),
    saveProfile: (token: string, body: { contactName: string; phone: string; companyName?: string; consent: true }) =>
      call<Profile>('me', token, json('PUT', body)),
    labelOptions: (token: string) => call<LabelOptions>('label-options', token),
    /** The requests this LINE account has sent, newest first */
    requests: (token: string) => call<PortalRequest[]>('requests', token),
    /** `data` carries the request, `files` the artwork. The browser writes the multipart header itself. */
    send(token: string, request: ErpRequest, files: File[]) {
      const body = new FormData();
      body.append('data', JSON.stringify(request));
      for (const file of files) body.append('files', file, file.name);
      return call<{ code: string }>('requests', token, { method: 'POST', body });
    },
  };
}

export type ErpClient = ReturnType<typeof erpClient>;
