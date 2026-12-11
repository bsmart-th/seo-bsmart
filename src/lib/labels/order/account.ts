// The line above the confirm button that tells a customer who is already logged in with LINE which account the
// order will go out with, and lets them log out (the markup is LabelSend.astro).
// LINE's script is asked at page load only in a browser where a login was seen before: a first-time visitor still
// meets LINE only when they confirm an order.
import { account, type Liff } from './line';

/** Left in the browser while a LINE login is known here */
const SEEN = 'label-order-line';

export interface AccountLine {
  /** Says what LINE knows now. Returns the account's display name, or null (not logged in, or LINE gave no name). */
  show(liff: Liff): string | null;
  /** While an order is on its way the customer cannot log out */
  lock(locked: boolean): void;
}

/** True in a browser that was logged in with LINE the last time this page looked */
export function loggedInBefore(): boolean {
  try {
    return localStorage.getItem(SEEN) !== null;
  } catch {
    return false;
  }
}

/** Notes whether a LINE login is known in this browser, for the next time the order page opens */
export function rememberLogin(known: boolean): void {
  try {
    if (known) localStorage.setItem(SEEN, '1');
    else localStorage.removeItem(SEEN);
  } catch {
    // a browser that keeps nothing: LINE is asked again when the customer confirms
  }
}

export function setUpAccount(form: HTMLFormElement): AccountLine {
  const part = (name: string) => form.querySelector<HTMLElement>(`[data-send-${name}]`)!;
  const logout = part('logout') as HTMLButtonElement;
  let shown: Liff | null = null;
  let timer = 0;

  const show = (liff: Liff): string | null => {
    shown = liff;
    window.clearTimeout(timer);
    const who = account(liff);
    part('account').hidden = !who;
    // the note under the button: "you will be asked to log in", or "the order goes out with this account"
    part('note-login').hidden = who !== null;
    part('note-ready').hidden = !who;
    rememberLogin(who !== null);
    if (!who) return null;
    part('account-name').textContent = who.name ? ` ในชื่อ ${who.name}` : '';
    logout.textContent = who.name ? 'ไม่ใช่คุณ? ออกจากระบบ' : 'ออกจากระบบ';
    // inside the LINE app the customer is always the owner of that app: there is nothing to log out of
    logout.hidden = liff.isInClient();
    // when the login runs out with the page still open, the line goes: confirming will ask LINE again
    timer = window.setTimeout(() => show(liff), who.msLeft + 1000);
    return who.name;
  };

  logout.addEventListener('click', () => {
    if (!shown) return;
    shown.logout();
    show(shown);
  });

  return { show, lock: (locked) => (logout.disabled = locked) };
}
