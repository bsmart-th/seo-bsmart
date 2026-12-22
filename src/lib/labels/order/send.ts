// Runs a real label order from the confirm button to the request number (the markup is LabelSend.astro):
//   1. check the form  2. ask LINE who the customer is, sending them to LINE's login page when needed
//   3. save their contact details in the ERP  4. on a site that takes payments, an order with its design is paid
//      by PromptPay first (pay.ts): it goes on only once Stripe says the money is in
//   5. hand over the order with its files  6. show the request number and the way to the shop's LINE chat (chat.ts)
// A customer who is already logged in sees it above the button (account.ts).
// The trip to LINE's login page reloads this page, so the form is kept first (draft.ts) and the order carries on
// by itself when the customer comes back. The form is kept the same way while the QR code is up: a phone may
// reload the page while the customer is away in their bank app.
import type { Paid } from '../../pay/shared';
import type { Design } from '../design';
import type { PictureCut } from '../picture';
import { formatNumber as n, type LabelRequest, type QuoteResult } from '../quote';
import { loggedInBefore, setUpAccount } from './account';
import { setUpChat } from './chat';
import { checkOrder, type Problem } from './check';
import type { OrderConfig } from './config';
import { dropDraft, fillFields, keepDraft, readDraft, readFields, type Draft } from './draft';
import { erpClient, OrderError } from './erp';
import { backFromLine, idToken, line, logIn, type Liff } from './line';
import { setUpPay } from './pay';
import { erpRequest, findOption, type OrderFacts } from './payload';
import type { Pointer } from './point';

/** What the order form (LabelConfigurator.astro) lends to this module and to the trial page (trial.ts) */
export interface OrderPage {
  form: HTMLFormElement;
  /** The order as the form stands */
  order(): { request: LabelRequest; cut: PictureCut | null; result: QuoteResult };
  /** The design of step 2 and the files added beside it */
  design: Design;
  pointer: Pointer;
  /** Works the page out again after its fields were filled in from here */
  render(): void;
}

const TEXT = {
  checking: 'กำลังตรวจสอบ…',
  toLine: 'กำลังพาไปเข้าสู่ระบบ LINE…',
  backFromLine: 'กำลังตรวจสอบการเข้าสู่ระบบ LINE…',
  toPay: 'กำลังเตรียม QR พร้อมเพย์…',
  backToPay: 'กำลังตรวจสอบการชำระเงิน…',
  sending: 'กำลังส่งคำสั่งและไฟล์ที่แนบ อย่าเพิ่งปิดหน้านี้…',
  closed: 'ระบบรับคำสั่งออนไลน์ปิดอยู่ชั่วคราว',
  lineFailed: 'เปิดระบบเข้าสู่ระบบของ LINE ไม่ได้ ตรวจอินเทอร์เน็ต หรือปิดตัวบล็อกโฆษณาแล้วลองใหม่',
  notLoggedIn: 'ยังไม่ได้เข้าสู่ระบบ LINE กดยืนยันอีกครั้งเพื่อเข้าสู่ระบบ',
  loginRefused: 'ยืนยันตัวตนกับ LINE ไม่ผ่าน กดยืนยันอีกครั้งเพื่อเข้าสู่ระบบใหม่',
  formLost: 'เข้าสู่ระบบ LINE แล้ว แต่ข้อมูลที่กรอกไว้ไม่ได้ตามมาด้วย กรอกอีกครั้งแล้วกดยืนยันได้เลย',
  filesLost: 'เข้าสู่ระบบ LINE แล้ว แต่เบราว์เซอร์นี้เก็บไฟล์แบบงานไว้ให้ไม่ได้ ใส่อีกครั้งที่ข้อ 2 แล้วกดยืนยัน',
  filesLostPaying: 'เบราว์เซอร์นี้เก็บไฟล์แบบงานไว้ให้ไม่ได้ ใส่อีกครั้งที่ข้อ 2 แล้วกดยืนยัน ถ้าชำระเงินไปแล้วระบบจะไม่เก็บซ้ำ',
  qrGone: 'QR ที่ค้างไว้ใช้ไม่ได้แล้ว กดยืนยันอีกครั้งเพื่อรับ QR ใหม่',
  unreachable: 'เชื่อมต่อระบบรับคำสั่งไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่',
  failed: 'ส่งคำสั่งไม่สำเร็จ ลองใหม่อีกครั้ง',
};

const paidLine = (paid: Paid) =>
  paid.test ? `ทดสอบการชำระเงิน ${n(paid.amount, 2)} บาท (โหมดทดสอบ ไม่ใช่เงินจริง)` : `ชำระเงินแล้ว ${n(paid.amount, 2)} บาท ทางพร้อมเพย์`;
const paidNoOrder = (paid: Paid) =>
  `คุณชำระเงินแล้ว ${n(paid.amount, 2)} บาท แต่คำสั่งยังไม่ได้ส่ง กรอกรายการเดิมอีกครั้งแล้วกดยืนยัน ระบบจะไม่เก็บเงินซ้ำ`;

function messageFor(error: unknown): string {
  if (!(error instanceof OrderError)) return TEXT.failed;
  if (error.status === 0) return TEXT.unreachable;
  if (error.status === 401) return TEXT.loginRefused;
  // every other refusal comes with the ERP's own words for the customer
  return error.message || `${TEXT.failed} (${error.status})`;
}

export function setUpSend(page: OrderPage, config: OrderConfig): void {
  const { form } = page;
  const erp = erpClient(config.api);
  const part = (name: string) => form.querySelector<HTMLElement>(`[data-send-${name}]`)!;
  const button = part('button') as HTMLButtonElement;
  const who = setUpAccount(form);
  const chat = setUpChat(form);
  const pay = setUpPay(form);
  let sending = false;

  const say = (status: string, problem = '') => {
    part('status').hidden = !status;
    part('status').textContent = status;
    part('problem').hidden = !problem;
    part('problem').textContent = problem;
    part('help').hidden = !problem;
  };
  const busy = (status: string) => {
    sending = true;
    button.disabled = true;
    who.lock(true);
    say(status);
  };
  const stop = (problem = '') => {
    sending = false;
    button.disabled = false;
    who.lock(false);
    say('', problem);
  };
  /** After coming back from LINE the page opens at its top: bring the button and its messages into view */
  const reveal = () => part('box').scrollIntoView({ block: 'center' });

  /** A problem with a field of its own is shown beside that field; any other is said here, by the button */
  const point = (problem: Problem) => stop(page.pointer.show(problem) ? '' : problem.message);

  /** `name` = the LINE display name the order went out with, when LINE gave one */
  const done = (code: string, name: string | null, facts: OrderFacts) => {
    sending = false;
    who.lock(false);
    say('');
    button.hidden = true;
    part('note').hidden = true;
    part('code').textContent = code;
    part('sent-as').hidden = !name;
    part('sent-as').textContent = name ? `ส่งด้วยบัญชี LINE ${name}` : '';
    part('paid').hidden = !facts.paid;
    part('paid').textContent = facts.paid ? paidLine(facts.paid) : '';
    // a customer who asked for a design has no file to be checked
    part('next-check').hidden = facts.brief !== null;
    part('next-design').hidden = facts.brief === null;
    chat.show(code, facts);
    part('sent').hidden = false;
    reveal();
  };

  const toLine = async (liff: Liff) => {
    say(TEXT.toLine);
    await keepDraft({ fields: readFields(form), files: page.design.added(), design: page.design.file() });
    logIn(liff);
  };

  /** Asks the browser to hold a reload or a closed tab while the files are on their way */
  const holdPage = (event: BeforeUnloadEvent) => event.preventDefault();

  /** `afterLogin`: the customer has just been to LINE's login page, so they are not sent there a second time */
  const send = async (afterLogin: boolean) => {
    const { request, cut, result } = page.order();
    const files = page.design.all();
    const design = page.design.file();
    const problem = checkOrder(form, result, files, design !== null);
    if (problem) return point(problem);
    page.pointer.show(null);
    if (!result.ok) return;
    const data = new FormData(form);
    const text = (name: string) => String(data.get(name) ?? '').trim();
    const brief = data.has('design') ? text('brief') : null;
    // an order that asks the team for a design is not paid on the page: its price is settled in the chat
    const paying = pay !== null && brief === null;
    const order = { request, quote: result.quote, cut, cutting: text('cut'), design: design?.name ?? null, brief, files: files.length, address: text('address') };

    busy(TEXT.checking);
    try {
      // asked first, so nobody logs in to LINE only to find the ERP is not taking orders
      if (!(await erp.config()).enabled) return stop(TEXT.closed);
      const liff = await line(config.liffId).catch(() => null);
      if (!liff) return stop(TEXT.lineFailed);
      const token = idToken(liff);
      const name = who.show(liff);
      if (!token) return afterLogin ? stop(TEXT.notLoggedIn) : await toLine(liff);

      try {
        // the ERP copies the contact details of the LINE account onto the request, so they are saved first.
        // A shop name given on the ERP's own LINE page is kept.
        const { companyName } = await erp.profile(token);
        await erp.saveProfile(token, { contactName: text('name'), phone: text('phone'), ...(companyName ? { companyName } : {}), consent: true });
        const options = await erp.labelOptions(token);
        const ids = options.available ? findOption(options, result.quote.material.name) : null;
        if (!ids) return stop(`วัสดุ ${result.quote.material.name} ยังสั่งทางหน้าเว็บไม่ได้`);

        let paid: Paid | null = null;
        if (paying) {
          say(TEXT.toPay);
          await keepDraft({ fields: readFields(form), files: page.design.added(), design: page.design.file() });
          const outcome = await pay.collect(
            { order: { request, ...(cut && { outline: cut.outline }) }, email: text('email'), amount: result.quote.totalWithShipping },
            () => say(''),
          );
          if (!outcome.paid) return stop(outcome.problem);
          paid = outcome.paid;
        }
        const facts: OrderFacts = { ...order, paid, email: paid ? text('email') : '' };

        say(TEXT.sending);
        window.addEventListener('beforeunload', holdPage);
        const { code } = await erp.send(token, erpRequest(facts, ids), files);
        void dropDraft();
        if (paid) pay?.sent(paid, code);
        done(code, name, facts);
      } catch (error) {
        // LINE's token was refused (run out, or logged out elsewhere): one fresh login, then the order carries on
        if (error instanceof OrderError && error.status === 401 && !afterLogin) return await toLine(liff);
        throw error;
      } finally {
        window.removeEventListener('beforeunload', holdPage);
      }
    } catch (error) {
      stop(messageFor(error));
    }
  };

  const restore = async (draft: Draft) => {
    fillFields(form, draft.fields);
    if (draft.design) await page.design.choose(draft.design);
    page.design.add(draft.files);
    page.render();
  };

  /** LINE has sent the customer back: put the form back, finish the login and carry on with the order */
  const resume = async () => {
    busy(TEXT.backFromLine);
    reveal();
    const draft = await readDraft();
    if (draft) await restore(draft);
    // the form has grown back to its full height
    reveal();
    const liff = await line(config.liffId).catch(() => null);
    if (liff) who.show(liff);
    // LINE's own values leave the address bar, so opening the page again starts a new order.
    // The draft stays until the order is in: on some phones LINE's script opens this page a second time.
    history.replaceState(history.state, '', location.pathname);
    const loggedIn = liff !== null && idToken(liff) !== null;
    if (!draft) return stop(loggedIn ? TEXT.formLost : '');
    if (!loggedIn) return stop(TEXT.notLoggedIn);
    if (draft.filesLost) return stop(TEXT.filesLost);
    await send(true);
  };

  /**
   * The page was opened again with a payment under way: a phone often reloads it while the customer is away in
   * their bank app. The form is put back and the order carries on: Stripe is asked, then the QR code comes back
   * or the paid order is sent. A new QR code is never made here: that takes the confirm button.
   */
  const resumePayment = async () => {
    busy(TEXT.backToPay);
    const draft = await readDraft();
    if (!draft) {
      // The order is gone from this browser (the page was left for long): a payment not made is called off and
      // the page starts afresh, without a word. One already made is said.
      const paid = await pay!.leftover();
      if (!paid) {
        void dropDraft();
        return stop();
      }
      reveal();
      return stop(paidNoOrder(paid));
    }
    await restore(draft);
    reveal();
    if (draft.filesLost) return stop(TEXT.filesLostPaying);
    if (!(await pay!.alive())) return stop(TEXT.qrGone);
    await send(true);
  };

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!sending) void send(false);
  });
  // coming back with the browser's back button shows the page as it was left: free the button again,
  // unless the QR code is still up and waiting
  window.addEventListener('pageshow', (event) => event.persisted && !pay?.waiting() && stop());

  if (backFromLine()) return void resume();
  if (pay?.pending()) return void resumePayment();
  void dropDraft();
  // a browser that was logged in last time: say so at once, without waiting for the confirm button
  if (loggedInBefore()) void line(config.liffId).then(who.show, () => {});
}
