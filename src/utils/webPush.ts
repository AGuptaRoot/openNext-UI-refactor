/**
 * CRM 3.62.0 — browser alerts (web push through Firebase Cloud Messaging).
 *
 * The user turns them on from the notification bell. The browser asks for permission, the CRM registers its
 * own service worker (GET /push/sw.js, scope /api/plugins/<id>/push/ — it never controls CRM pages), the
 * Firebase JS SDK turns the push subscription into an FCM token, and the token is registered as a "web"
 * device of the signed-in user (POST /devices/register). The server then sends every alert to it, like a phone.
 *
 * Only the token and the user it belongs to are kept in this browser (localStorage), so the CRM can switch it
 * off later and notice when another person signs in here (the token is then removed, never handed over).
 * The Firebase SDK is loaded only when browser alerts are used.
 */
import { crmApi } from '../services/api';
import { CRM_UI_VERSION } from '../buildInfo';
import type { WebPushClientConfig } from '../types/admin';

const API_BASE = '/api/plugins/openext-crm-suite';
const SW_SCOPE = `${API_BASE}/push/`;
const STORE_KEY = 'crm-web-push';
const FIREBASE_APP_NAME = 'opennext-crm-push';

/**
 * CRM 3.64.8: 'unregistered' = this browser thinks alerts are on, but the server has no device for it and a quiet
 * re-registration failed ("Turn on again").
 */
export type WebPushState = 'unsupported' | 'unavailable' | 'blocked' | 'off' | 'on' | 'unregistered';

/** CRM 3.64.8: the last problem of the automatic refresh on page load ('' = none) — shown on My Alerts. */
let lastProblem = '';
export function webPushProblem(): string {
  return lastProblem;
}
const problemText = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback);

interface Stored {
  token: string;
  userId: string;
}

export function webPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.isSecureContext === true &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

function readStored(): Stored | null {
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<Stored>;
    return v && typeof v.token === 'string' && typeof v.userId === 'string' ? { token: v.token, userId: v.userId } : null;
  } catch {
    return null;
  }
}

function writeStored(value: Stored | null): void {
  try {
    if (value) window.localStorage.setItem(STORE_KEY, JSON.stringify(value));
    else window.localStorage.removeItem(STORE_KEY);
  } catch {
    /* private mode: alerts still work until the page closes */
  }
}

/** The CRM page in the CMS (…/runtime/openext-crm-suite/dashboard): where a clicked alert opens. */
function crmBasePath(): string {
  const path = window.location.pathname;
  const m = path.match(/^(.*\/runtime\/openext-crm-suite)(?:\/|$)/);
  return m ? `${m[1]}/dashboard` : path || '/';
}

/** A short, non-identifying device name ("Chrome on Windows"). */
function deviceName(): string {
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  const os = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : '';
  return os ? `${browser} on ${os}` : browser;
}

async function activeRegistration(): Promise<ServiceWorkerRegistration> {
  const url = `${API_BASE}/push/sw.js?base=${encodeURIComponent(crmBasePath())}`;
  const reg = await navigator.serviceWorker.register(url, { scope: SW_SCOPE });
  if (reg.active) return reg;
  const worker = reg.installing || reg.waiting;
  if (worker) {
    await new Promise<void>((resolve) => {
      const done = () => {
        if (worker.state === 'activated') {
          worker.removeEventListener('statechange', done);
          resolve();
        }
      };
      worker.addEventListener('statechange', done);
      done();
      window.setTimeout(resolve, 10000);
    });
  }
  return reg;
}

async function firebaseMessaging(setup: WebPushClientConfig) {
  const [{ initializeApp, getApps }, messaging] = await Promise.all([import('firebase/app'), import('firebase/messaging')]);
  if (!(await messaging.isSupported())) throw new Error('This browser cannot receive Firebase alerts.');
  const app = getApps().find((a) => a.name === FIREBASE_APP_NAME) || initializeApp(setup.config!, FIREBASE_APP_NAME);
  return { messaging, instance: messaging.getMessaging(app) };
}

async function fetchToken(setup: WebPushClientConfig): Promise<string> {
  const reg = await activeRegistration();
  const { messaging, instance } = await firebaseMessaging(setup);
  const token = await messaging.getToken(instance, { vapidKey: setup.vapidKey, serviceWorkerRegistration: reg });
  if (!token) throw new Error('The browser did not give a push token.');
  return token;
}

async function register(token: string): Promise<void> {
  await crmApi.registerPushDevice({ token, platform: 'web', appVersion: CRM_UI_VERSION, deviceName: deviceName() });
}

async function loadSetup(): Promise<WebPushClientConfig | null> {
  try {
    const res = await crmApi.getWebPushConfig();
    return res.data && res.data.enabled && res.data.config && res.data.vapidKey ? res.data : null;
  } catch {
    return null;
  }
}

/**
 * Where browser alerts stand for this user in this browser. CRM 3.64.8: "on" is confirmed with the server
 * (POST /devices/status); when the server has no device for this browser it registers again quietly, and only
 * says 'unregistered' when that fails too.
 */
export async function webPushState(userId: string): Promise<WebPushState> {
  if (!webPushSupported()) return 'unsupported';
  const setup = await loadSetup();
  if (!setup) return 'unavailable';
  if (Notification.permission === 'denied') return 'blocked';
  const stored = readStored();
  if (!(stored && stored.userId === userId && Notification.permission === 'granted')) return 'off';
  try {
    const res = await crmApi.getPushDeviceStatus(stored.token);
    if (res.data && res.data.registered) return 'on';
  } catch {
    // The server cannot be asked right now: keep what this browser knows.
    return 'on';
  }
  try {
    const token = await fetchToken(setup);
    await register(token);
    writeStored({ token, userId });
    lastProblem = '';
    return 'on';
  } catch (err: unknown) {
    lastProblem = problemText(err, 'This browser could not be registered again.');
    return 'unregistered';
  }
}

/** Turn browser alerts on (asks the browser for permission). Resolves to the new state. */
export async function enableWebPush(userId: string): Promise<WebPushState> {
  if (!webPushSupported()) return 'unsupported';
  const setup = await loadSetup();
  if (!setup) return 'unavailable';
  const permission = await Notification.requestPermission();
  if (permission === 'denied') return 'blocked';
  if (permission !== 'granted') return 'off';
  const token = await fetchToken(setup);
  await register(token);
  writeStored({ token, userId });
  lastProblem = '';
  return 'on';
}

/** Turn browser alerts off for this browser. */
export async function disableWebPush(): Promise<WebPushState> {
  const stored = readStored();
  writeStored(null);
  if (stored) {
    await crmApi.unregisterPushDevice(stored.token).catch(() => undefined);
    try {
      const setup = await loadSetup();
      if (setup) {
        const { messaging, instance } = await firebaseMessaging(setup);
        await messaging.deleteToken(instance);
      }
    } catch {
      /* the server already forgot the token */
    }
  }
  return 'off';
}

/**
 * On every CRM load: keep the token fresh for the user who turned alerts on; a different person signed in
 * here → the old token is removed (alerts of one user never reach another).
 */
export async function syncWebPush(userId: string): Promise<void> {
  if (!webPushSupported() || !userId) return;
  const stored = readStored();
  if (!stored) return;
  if (stored.userId !== userId) {
    // The token is moved to this user only so that this user may remove it; nothing is sent in between.
    await register(stored.token).catch(() => undefined);
    await crmApi.unregisterPushDevice(stored.token).catch(() => undefined);
    writeStored(null);
    return;
  }
  if (Notification.permission !== 'granted') {
    await crmApi.unregisterPushDevice(stored.token).catch(() => undefined);
    writeStored(null);
    return;
  }
  const setup = await loadSetup();
  if (!setup) return;
  try {
    const token = await fetchToken(setup);
    if (token !== stored.token) await crmApi.unregisterPushDevice(stored.token).catch(() => undefined);
    await register(token);
    writeStored({ token, userId });
    lastProblem = '';
  } catch (err: unknown) {
    // CRM 3.64.8: no longer silent — My Alerts shows it (tried again on the next load).
    lastProblem = problemText(err, 'Browser alerts could not be refreshed.');
  }
}

/** A clicked alert in an open CRM tab: the service worker asks the page to open the alert's link. */
export function onWebPushOpen(callback: (link: string) => void): () => void {
  if (!webPushSupported()) return () => undefined;
  const handler = (event: MessageEvent) => {
    const data = event.data as { type?: string; link?: string } | null;
    if (data && data.type === 'crm-push-open' && typeof data.link === 'string' && /^\/(?!\/)\S{0,300}$/.test(data.link)) callback(data.link);
  };
  navigator.serviceWorker.addEventListener('message', handler);
  try {
    navigator.serviceWorker.startMessages();
  } catch {
    /* older browsers deliver without it */
  }
  return () => navigator.serviceWorker.removeEventListener('message', handler);
}

/** A link the CMS page was opened with (…/dashboard?crmOpen=/leads/123), once. */
export function takeOpenLinkFromUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    const url = new URL(window.location.href);
    const link = url.searchParams.get('crmOpen') || '';
    if (!link) return '';
    url.searchParams.delete('crmOpen');
    window.history.replaceState(window.history.state, '', url.pathname + (url.search || '') + url.hash);
    return /^\/(?!\/)\S{0,300}$/.test(link) ? link : '';
  } catch {
    return '';
  }
}
