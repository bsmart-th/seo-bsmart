// The "my requests" page (the markup is LabelRequests.astro): the customer logs in with LINE and sees the requests
// that LINE account has sent, each with how far it has come (progress.ts).
// The ERP answers only with the requests of the account whose ID token is sent; nothing is kept in the browser.
import { rememberLogin } from './account';
import type { OrderConfig } from './config';
import { erpClient, OrderError } from './erp';
import { account, backFromLine, idToken, line, logIn, type Liff } from './line';
import { requestCard } from './request-card';

const TEXT = {
  checking: 'กำลังตรวจสอบการเข้าสู่ระบบ LINE…',
  loading: 'กำลังโหลดคำขอของคุณ…',
  login: 'เข้าสู่ระบบด้วยบัญชี LINE ที่ใช้สั่ง เพื่อดูคำขอและสถานะของคุณ',
  notLoggedIn: 'ยังไม่ได้เข้าสู่ระบบ LINE กดปุ่มด้านล่างเพื่อเข้าสู่ระบบ',
  expired: 'การเข้าสู่ระบบ LINE หมดอายุแล้ว เข้าสู่ระบบอีกครั้งเพื่อดูคำขอ',
  lineFailed: 'เปิดระบบเข้าสู่ระบบของ LINE ไม่ได้ ตรวจอินเทอร์เน็ต หรือปิดตัวบล็อกโฆษณาแล้วลองใหม่',
  unreachable: 'เชื่อมต่อระบบของร้านไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่',
  failed: 'โหลดคำขอไม่สำเร็จ ลองใหม่อีกครั้ง',
};

type View = 'status' | 'login' | 'problem' | 'box';

export function setUpRequests(root: HTMLElement, config: OrderConfig): void {
  const erp = erpClient(config.api);
  const part = (name: string) => root.querySelector<HTMLElement>(`[data-requests-${name}]`)!;
  const template = root.querySelector<HTMLTemplateElement>('template')!;
  const refresh = part('refresh') as HTMLButtonElement;
  let liff: Liff | null = null;

  const show = (view: View, words = '') => {
    for (const name of ['status', 'login', 'problem', 'box'] as const) part(name).hidden = name !== view;
    if (view === 'status') part('status').textContent = words;
    if (view === 'login') part('login-text').textContent = words;
    if (view === 'problem') part('problem-text').textContent = words;
  };

  const askLogin = (words: string) => {
    rememberLogin(false);
    show('login', words);
  };

  const load = async () => {
    const token = liff && idToken(liff);
    if (!liff || !token) return askLogin(TEXT.login);
    const who = account(liff);
    rememberLogin(true);
    // the list already on the page stays in view while it is read again
    if (part('box').hidden) show('status', TEXT.loading);
    refresh.disabled = true;
    try {
      const requests = await erp.requests(token);
      part('account-name').textContent = who?.name ? ` ${who.name}` : '';
      // inside the LINE app the customer is always the owner of that app: there is nothing to log out of
      part('logout').hidden = liff.isInClient();
      part('empty').hidden = requests.length > 0;
      part('list').replaceChildren(...requests.map((request) => requestCard(template, request)));
      part('count').textContent = requests.length > 0 ? `${requests.length} คำขอ` : '';
      show('box');
    } catch (error) {
      if (error instanceof OrderError && error.status === 401) return askLogin(TEXT.expired);
      const unreachable = error instanceof OrderError && error.status === 0;
      // every other refusal comes with the ERP's own words for the customer
      show('problem', unreachable ? TEXT.unreachable : (error instanceof OrderError && error.message) || TEXT.failed);
    } finally {
      refresh.disabled = false;
    }
  };

  const start = async () => {
    show('status', TEXT.checking);
    const back = backFromLine();
    liff = await line(config.liffId).catch(() => null);
    // LINE's own values leave the address bar
    if (back) history.replaceState(history.state, '', location.pathname);
    // a login cancelled at LINE comes back with an error that stops LINE's script: without it the script starts
    if (!liff && back) liff = await line(config.liffId).catch(() => null);
    if (!liff) return back ? askLogin(TEXT.notLoggedIn) : show('problem', TEXT.lineFailed);
    if (!idToken(liff)) return askLogin(back ? TEXT.notLoggedIn : TEXT.login);
    await load();
  };

  part('login-button').addEventListener('click', () => {
    if (!liff) return void start();
    show('status', 'กำลังพาไปเข้าสู่ระบบ LINE…');
    logIn(liff);
  });
  part('retry').addEventListener('click', () => void (liff ? load() : start()));
  refresh.addEventListener('click', () => void load());
  part('logout').addEventListener('click', () => {
    liff?.logout();
    part('list').replaceChildren();
    askLogin(TEXT.login);
  });
  // coming back with the browser's back button shows the page as it was left: read the list again
  window.addEventListener('pageshow', (event) => event.persisted && void start());

  void start();
}
