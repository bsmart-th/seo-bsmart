// LINE login for the label order. The customer is asked to log in only when they confirm an order, so LINE's
// script (LIFF) is loaded at that moment and not with the page. The one exception is a browser that has logged in
// here before: there the page asks LINE at once, to say who is logged in (account.ts).
// The ERP checks the ID token with LINE on every call.

/** The parts of LINE's LIFF script this page uses */
export interface Liff {
  init(config: { liffId: string }): Promise<void>;
  isInClient(): boolean;
  isLoggedIn(): boolean;
  login(options?: { redirectUri?: string }): void;
  logout(): void;
  getIDToken(): string | null;
  /** `name` is there only when the LIFF app asks for the customer's profile */
  getDecodedIDToken(): { exp?: number; name?: string } | null;
}

declare global {
  interface Window {
    liff?: Liff;
    /** A stand-in for LINE when trying the page on a developer's machine. Never read by the built site. */
    __LINE_STAND_IN__?: Liff;
  }
}

// The "edge" path always serves the current version 2 script. LINE closed liff.login() in outside browsers
// for versions 2.20.0 – 2.31.0, so a pinned old copy must not be used.
const SDK_URL = 'https://static.line-scdn.net/liff/edge/2/sdk.js';

/** An ID token lives for an hour. One with less than this left is not used: the upload could outlast it. */
const MIN_SECONDS_LEFT = 120;

let ready: Promise<Liff> | null = null;

function loadScript(): Promise<Liff> {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SDK_URL;
    script.onload = () => (window.liff ? resolve(window.liff) : reject(new Error('LIFF')));
    script.onerror = () => reject(new Error('LIFF'));
    document.head.append(script);
  });
}

/**
 * LINE's script, loaded and started. Coming back from LINE's login page, this is what finishes the login
 * and takes LINE's own values out of the address bar.
 */
export function line(liffId: string): Promise<Liff> {
  ready ??= (async () => {
    const liff = import.meta.env.DEV && window.__LINE_STAND_IN__ ? window.__LINE_STAND_IN__ : await loadScript();
    await liff.init({ liffId });
    return liff;
  })();
  // a failed load can be tried again with the next press
  ready.catch(() => (ready = null));
  return ready;
}

/** Seconds for which the customer's ID token can still be used. 0 = never logged in, or the token is about to run out. */
function secondsLeft(liff: Liff): number {
  if (!liff.isLoggedIn()) return 0;
  return Math.max(0, (liff.getDecodedIDToken()?.exp ?? 0) - Date.now() / 1000 - MIN_SECONDS_LEFT);
}

/** The customer's ID token, or null when they have to log in */
export function idToken(liff: Liff): string | null {
  return secondsLeft(liff) > 0 ? liff.getIDToken() : null;
}

export interface LineAccount {
  /** The LINE display name, or null when LINE gave none */
  name: string | null;
  /** How long this login can still send an order */
  msLeft: number;
}

/** The LINE account an order would go out with right now, or null when the customer has to log in first */
export function account(liff: Liff): LineAccount | null {
  if (!idToken(liff)) return null;
  const name = (liff.getDecodedIDToken()?.name ?? '').trim().slice(0, 60);
  return { name: name || null, msLeft: secondsLeft(liff) * 1000 };
}

/** Set in the tab that is opened again inside the LINE app for a new token */
const OPENED_AGAIN = 'label-order-opened-again';

/**
 * Leaves for LINE's login page; LINE sends the customer back to this page. Everything typed must be kept first
 * (draft.ts). Inside the LINE app there is no login page: opening the page again gives a new token.
 */
export function logIn(liff: Liff): void {
  if (liff.isInClient()) {
    sessionStorage.setItem(OPENED_AGAIN, '1');
    location.reload();
    return;
  }
  if (liff.isLoggedIn()) liff.logout();
  liff.login({ redirectUri: location.origin + location.pathname });
}

/** True when the customer has just come back from logIn(). LINE adds its own values to the address, also when the login was cancelled. */
export function backFromLine(): boolean {
  const openedAgain = sessionStorage.getItem(OPENED_AGAIN) !== null;
  sessionStorage.removeItem(OPENED_AGAIN);
  const query = new URLSearchParams(location.search);
  return openedAgain || query.has('liffClientId') || query.has('liffOAuth2Error');
}
