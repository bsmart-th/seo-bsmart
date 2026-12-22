// Paying for an order by PromptPay before it goes to the ERP. The markup is LabelPay.astro; the server side is
// src/pages/api/pay with lib/pay. The page asks our server for a QR code, shows it, and keeps asking whether the
// money is in. Every answer is Stripe's own, fetched by the server at that moment: the page never decides it.
// The payment is remembered in this browser until its order is in, so a customer who has paid is never asked to
// pay twice: not after a reload, not after a trip to LINE's login page, not when the ERP could not be reached.
import { PAY_API, type Paid, type Payment, type PayOrder, type PayRefusal } from '../../pay/shared';
import { formatNumber as n } from '../quote';

/** How often Stripe is asked while the QR code is up: quickly at first, then, for a customer who takes long, less often */
const POLL_MS = 3000;
const POLL_SLOW_MS = 8000;
const QUICK_POLLS = 40;
/**
 * A QR code is called off when it has been up this long, so a page left open does not ask forever and an old code
 * is not paid later. The same half hour as the copy of the form that is kept beside it (draft.ts).
 */
const WAIT_LIMIT_MS = 30 * 60 * 1000;
const KEPT = 'label-order-payment';

type Kept = Pick<Payment, 'id' | 'secret'>;

/** offline = our own server could not be reached */
class PayError extends Error {
  constructor(readonly reason: PayRefusal | 'offline') {
    super(reason);
  }
}

const TEXT = {
  offline: 'เชื่อมต่อระบบชำระเงินไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่',
  closed: 'ระบบชำระเงินออนไลน์ปิดอยู่ชั่วคราว',
  amount: 'ยอดนี้ชำระด้วยพร้อมเพย์ทางหน้าเว็บไม่ได้ (รับได้ 10 – 999,999.99 บาท)',
  refused: 'สร้าง QR พร้อมเพย์ไม่สำเร็จ ลองใหม่อีกครั้ง',
  failed: 'การชำระเงินไม่สำเร็จ หรือ QR นี้ใช้ไม่ได้แล้ว กดยืนยันอีกครั้งเพื่อรับ QR ใหม่',
  timedOut: 'QR นี้หมดเวลาแล้ว กดยืนยันอีกครั้งเพื่อรับ QR ใหม่',
  stale: 'ยอดที่ระบบคิดได้ไม่ตรงกับที่หน้านี้แสดง โหลดหน้านี้ใหม่แล้วลองอีกครั้ง',
  cancelFailed: 'ยกเลิกไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่',
};

function messageFor(error: unknown): string {
  const reason = error instanceof PayError ? error.reason : 'stripe';
  return reason === 'offline' ? TEXT.offline : reason === 'closed' ? TEXT.closed : reason === 'amount' ? TEXT.amount : TEXT.refused;
}

async function ask(name: string, body: unknown): Promise<Payment> {
  let response: Response;
  try {
    response = await fetch(`${PAY_API}/${name}/`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
  } catch {
    throw new PayError('offline');
  }
  const payload = (await response.json().catch(() => null)) as (Payment & { error?: PayRefusal }) | null;
  if (!response.ok || !payload) throw new PayError(payload?.error ?? 'stripe');
  return payload;
}

/** '' as the problem = the customer called the payment off */
export type PayOutcome = { paid: Paid; problem?: undefined } | { paid: null; problem: string };

export interface Pay {
  /** A payment was started in this browser and its order is not in yet */
  pending(): boolean;
  /** The QR code is up and Stripe is being asked */
  waiting(): boolean;
  /**
   * Takes the customer through paying `amount` baht for the order: resolves once Stripe has the money, or with what
   * went wrong. A payment already made for the same amount is used again. `onQr` runs when the QR code goes up.
   */
  collect(want: { order: PayOrder; email: string; amount: number }, onQr: () => void): Promise<PayOutcome>;
  /** The paid order is in the ERP as `code`: Stripe is told the number, and this browser forgets the payment */
  sent(paid: Paid, code: string): void;
  /**
   * Is the remembered payment worth carrying on with: still to be paid, or paid with its order not in yet?
   * One that is neither is forgotten. true as well when Stripe cannot be asked now: the confirm step says why.
   */
  alive(): Promise<boolean>;
  /**
   * For a page that has lost the order the payment was for: a payment already made is returned and stays
   * remembered; one that was not made is called off.
   */
  leftover(): Promise<Paid | null>;
}

/** null = the site takes no payments (LabelPay.astro is not on the page) */
export function setUpPay(form: HTMLFormElement): Pay | null {
  const box = form.querySelector<HTMLElement>('[data-pay-box]');
  if (!box) return null;
  const part = (name: string) => box.querySelector<HTMLElement>(`[data-pay-${name}]`)!;
  const cancelButton = part('cancel') as HTMLButtonElement;
  const steps = form.querySelectorAll<HTMLElement>('section.step');
  let open = false;

  // kept in the page too: some browsers store nothing
  let current: Kept | null = null;
  const kept = (): Kept | null => {
    if (current) return current;
    try {
      const found = JSON.parse(localStorage.getItem(KEPT) ?? 'null') as Partial<Kept> | null;
      if (found && typeof found.id === 'string' && typeof found.secret === 'string') current = { id: found.id, secret: found.secret };
    } catch {
      // nothing kept that can be read
    }
    return current;
  };
  const keep = ({ id, secret }: Kept) => {
    current = { id, secret };
    try {
      localStorage.setItem(KEPT, JSON.stringify(current));
    } catch {
      // the page itself still knows it
    }
  };
  const forget = () => {
    current = null;
    try {
      localStorage.removeItem(KEPT);
    } catch {
      // nothing was kept
    }
  };

  const paidOf = ({ id, amount, test }: Payment): Paid => ({ id, amount, test });
  /** Two amounts in baht, compared to the satang */
  const same = (a: number, b: number) => Math.round(a * 100) === Math.round(b * 100);
  const cancel = ({ id, secret }: Kept) => ask('cancel', { id, secret });

  /** The remembered payment as Stripe has it now. null = none. Throws when that cannot be found out. */
  const known = async (): Promise<Payment | null> => {
    const mine = kept();
    if (!mine) return null;
    try {
      return await ask('status', mine);
    } catch (error) {
      if (!(error instanceof PayError) || error.reason !== 'unknown') throw error;
      forget();
      return null;
    }
  };

  const show = (payment: Payment) => {
    part('amount').textContent = n(payment.amount, 2);
    const qr = part('qr') as HTMLImageElement;
    qr.hidden = !payment.qr;
    if (payment.qr) qr.src = payment.qr;
    part('test').hidden = !payment.test;
    part('test-page').hidden = !payment.testPage;
    if (payment.testPage) part('test-page').querySelector('a')!.href = payment.testPage;
    part('problem').hidden = true;
    cancelButton.disabled = false;
    box.hidden = false;
    // what is being paid for stays as it is until the payment is over
    steps.forEach((step) => (step.inert = true));
    open = true;
    box.scrollIntoView({ block: 'center' });
  };
  const hide = () => {
    box.hidden = true;
    steps.forEach((step) => (step.inert = false));
    open = false;
  };

  /** Shows the QR code and asks Stripe until the payment is over one way or the other */
  const wait = (payment: Payment) =>
    new Promise<PayOutcome>((resolve) => {
      const mine: Kept = { id: payment.id, secret: payment.secret };
      const since = Date.now();
      let timer = 0;
      let asked = 0;
      let asking = false;
      let over = false;

      const finish = (outcome: PayOutcome) => {
        over = true;
        window.clearTimeout(timer);
        document.removeEventListener('visibilitychange', onVisible);
        cancelButton.removeEventListener('click', onCancel);
        hide();
        resolve(outcome);
      };
      const settle = (now: Payment) => {
        if (now.state === 'waiting') return;
        if (now.state === 'failed') forget();
        finish(now.state === 'paid' ? { paid: paidOf(now) } : { paid: null, problem: TEXT.failed });
      };
      // asked only while the page is looked at; coming back from the bank app asks at once
      const later = () => {
        window.clearTimeout(timer);
        if (!over && document.visibilityState === 'visible') timer = window.setTimeout(() => void check(), asked < QUICK_POLLS ? POLL_MS : POLL_SLOW_MS);
      };
      const check = async () => {
        if (over || asking) return;
        asking = true;
        asked += 1;
        try {
          // past its time the code is called off; money that came in meanwhile still counts
          const late = Date.now() - since > WAIT_LIMIT_MS;
          const now = late ? await cancel(mine) : await ask('status', mine);
          if (over) return;
          if (late && now.state === 'failed') {
            forget();
            return finish({ paid: null, problem: TEXT.timedOut });
          }
          settle(now);
        } catch (error) {
          // Stripe no longer knows the payment, or payments were switched off. A question that did not get through is asked again.
          const gone = error instanceof PayError && (error.reason === 'unknown' || error.reason === 'closed');
          if (gone && !over) {
            forget();
            finish({ paid: null, problem: error.reason === 'closed' ? TEXT.closed : TEXT.failed });
          }
        } finally {
          asking = false;
          later();
        }
      };
      function onVisible() {
        if (document.visibilityState === 'visible') void check();
      }
      async function onCancel() {
        cancelButton.disabled = true;
        part('problem').hidden = true;
        try {
          // the money may have come in at this very moment: then the order goes on as paid
          const now = await cancel(mine);
          if (over) return;
          if (now.state === 'paid') return finish({ paid: paidOf(now) });
          forget();
          finish({ paid: null, problem: '' });
        } catch {
          if (over) return;
          cancelButton.disabled = false;
          part('problem').textContent = TEXT.cancelFailed;
          part('problem').hidden = false;
        }
      }

      show(payment);
      document.addEventListener('visibilitychange', onVisible);
      cancelButton.addEventListener('click', onCancel);
      later();
    });

  const otherAmount = (payment: Payment, amount: number) =>
    `คุณชำระเงินไว้แล้ว ${n(payment.amount, 2)} บาท แต่คำสั่งยังไม่ได้ส่ง และรายการตอนนี้ยอด ${n(amount, 2)} บาท ซึ่งไม่ตรงกัน ` +
    `แก้รายการให้ยอดเท่าที่ชำระไว้แล้วกดยืนยันอีกครั้ง หรือแจ้งทีมงานพร้อมรหัสการชำระ ${payment.id}`;

  return {
    pending: () => kept() !== null,
    waiting: () => open,

    async collect({ order, email, amount }, onQr) {
      try {
        let payment = await known();
        // a payment whose order is in already has done its work
        if (payment?.state === 'paid' && payment.order) payment = null;
        // a QR code for another total is called off, so it cannot be paid by mistake
        if (payment?.state === 'waiting' && !same(payment.amount, amount)) payment = await cancel(payment);
        if (payment?.state === 'paid') return same(payment.amount, amount) ? { paid: paidOf(payment) } : { paid: null, problem: otherAmount(payment, amount) };

        if (payment?.state !== 'waiting') {
          forget();
          payment = await ask('create', { order, email });
          keep(payment);
          if (!same(payment.amount, amount)) {
            // this page and the server do not agree on the price: an old copy of the page, most likely
            await cancel(payment).then(forget, () => {});
            return { paid: null, problem: TEXT.stale };
          }
        }
        onQr();
        return await wait(payment);
      } catch (error) {
        return { paid: null, problem: messageFor(error) };
      }
    },

    sent(paid, code) {
      const mine = kept();
      forget();
      // for the shop's own records at Stripe: the order is in whether or not this gets through
      if (mine?.id === paid.id) void ask('sent', { ...mine, code }).catch(() => {});
    },

    async alive() {
      try {
        const payment = await known();
        if (payment?.state === 'waiting' || (payment?.state === 'paid' && !payment.order)) return true;
        forget();
        return false;
      } catch {
        return true;
      }
    },

    async leftover() {
      try {
        let payment = await known();
        if (payment?.state === 'waiting') payment = await cancel(payment);
        if (payment?.state === 'paid' && !payment.order) return paidOf(payment);
        forget();
        return null;
      } catch {
        // cannot be found out now: it stays remembered, and the next confirm asks again
        return null;
      }
    },
  };
}
