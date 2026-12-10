// Where a real label order goes. Both settings are public (they end up in the page) and are set when the site is built:
//   PUBLIC_LINE_LIFF_ID    the LIFF app of the shop's LINE Login channel whose Endpoint URL is this site's order page
//   PUBLIC_LINE_ORDER_API  the ERP's customer API, for example https://erp.example.com/api/line
// Without both, the order page stays a trial page and sends nothing.

export interface OrderConfig {
  liffId: string;
  /** No slash at the end */
  api: string;
}

const liffId = (import.meta.env.PUBLIC_LINE_LIFF_ID ?? '').trim();
const api = (import.meta.env.PUBLIC_LINE_ORDER_API ?? '').trim().replace(/\/+$/, '');

export const orderConfig: OrderConfig | null = liffId && api ? { liffId, api } : null;

/** The same limits as the ERP (LINE_REQUEST_LIMITS). The ERP checks them again. */
export const ORDER_LIMITS = {
  files: 5,
  fileBytes: 10 * 1024 * 1024,
  totalBytes: 25 * 1024 * 1024,
  nameLength: 150,
  /** Ours, not the ERP's: the address and the design request travel inside the request's note, which holds 2,000 characters */
  addressLength: 500,
  briefLength: 700,
};
