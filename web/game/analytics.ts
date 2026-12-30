import type { Quality } from './quality';
import type { StartupFailure } from './startup';

export const ANALYTICS_PATH = '/api/analytics';
const CONSENT = 'quete-dakwa:analytics';
const CHANGE = 'quete:analytics';
export const IDLE_MS = 30_000;
export const FLUSH_MS = 30_000;
type Mode = 'walk' | 'benskin';
type Device = 'touch' | 'keyboard';
type Event = 'launch' | 'ready' | 'played' | 'active_seconds' | 'error';
export type AnalyticsEvent = {
  event: Event; mode: Mode; quality: Quality; device: Device;
  seconds?: number;
  error?: StartupFailure;
};
let fallback = false;

export function getAnalyticsConsent(): boolean {
  if (typeof window === 'undefined') return false;
  const privacy = navigator as Navigator & { globalPrivacyControl?: boolean };
  if (privacy.globalPrivacyControl || privacy.doNotTrack === '1') return false;
  try { return (localStorage.getItem(CONSENT) ?? (fallback ? 'yes' : 'no')) === 'yes'; }
  catch { return fallback; }
}
export function setAnalyticsConsent(value: boolean) {
  fallback = value;
  try { localStorage.setItem(CONSENT, value ? 'yes' : 'no'); } catch { /* facultatif */ }
  dispatchEvent(new window.Event(CHANGE));
}
export function watchAnalyticsConsent(change: () => void) {
  addEventListener(CHANGE, change);
  addEventListener('storage', change);
  return () => { removeEventListener(CHANGE, change); removeEventListener('storage', change); };
}

function send(event: AnalyticsEvent) {
  if (!getAnalyticsConsent()) return;
  // Aucun cookie, identifiant, position ou texte libre. Les statistiques ne
  // doivent jamais retarder le jeu ni générer d'erreur visible.
  try {
    void fetch(ANALYTICS_PATH, {
      method: 'POST', credentials: 'omit', keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      referrerPolicy: 'no-referrer', body: JSON.stringify(event),
    }).catch(() => {});
  } catch { /* réseau indisponible */ }
}

/** Compteur agrégé : aucune horloge persistante ni identifiant de session. */
export function createUsage(
  dimensions: Pick<AnalyticsEvent, 'mode' | 'quality' | 'device'>,
  emit: (event: AnalyticsEvent) => void = send,
  now = () => performance.now(),
) {
  let ready = false, playing = false, closed = false, failed = false;
  let visible = true, lastInput = -Infinity, cursor = now(), accumulated = 0;
  const report = (event: Event, extra: Pick<AnalyticsEvent, 'seconds' | 'error'> = {}) => emit({ ...dimensions, event, ...extra });
  report('launch');

  function tick(time = now()) {
    if (ready && visible && playing && !closed) {
      accumulated += Math.max(0, Math.min(time, lastInput + IDLE_MS) - cursor);
    }
    cursor = time;
  }
  function flush() {
    tick();
    const seconds = Math.floor(accumulated / 1000);
    if (seconds > 0) {
      // Ne pas compter les millisecondes deux fois, ni envoyer de rafale
      // d'événements après suspension du navigateur.
      accumulated -= seconds * 1000;
      report('active_seconds', { seconds: Math.min(seconds, 120) });
    }
  }
  return {
    ready() { if (!ready && !closed && !failed) { ready = true; report('ready'); } },
    input() {
      if (!ready || !visible || closed || failed) return;
      const time = now();
      tick(time);
      lastInput = time;
      if (!playing) { playing = true; report('played'); }
    },
    visibility(value: boolean) {
      if (closed) return;
      tick();
      visible = value;
      // Une reprise au premier plan n'est pas une nouvelle action de jeu.
      if (!value) { lastInput = -Infinity; flush(); }
    },
    flush,
    error(error: StartupFailure) {
      if (closed || failed) return;
      flush(); failed = true; ready = false;
      report('error', { error });
    },
    close() { if (!closed) { flush(); closed = true; } },
  };
}

export function startGameAnalytics(benskin: boolean, quality: Quality, container: HTMLElement) {
  // Le choix est explicite et ne s'applique qu'aux nouvelles tentatives.
  if (!getAnalyticsConsent()) return;
  const usage = createUsage({
    mode: benskin ? 'benskin' : 'walk', quality,
    device: matchMedia('(pointer: coarse)').matches ? 'touch' : 'keyboard',
  });
  const control = new AbortController();
  const options = { signal: control.signal };
  const input = () => usage.input();
  const keyboard = /^(Key[WAZQSDERV]|Arrow(Up|Down|Left|Right)|Digit[1234]|Numpad[1234]|Space)$/;
  addEventListener('keydown', (event) => {
    if (event.isTrusted && !event.ctrlKey && !event.metaKey && !event.altKey && keyboard.test(event.code)) input();
  }, options);
  container.addEventListener('pointermove', (event) => {
    if (event.isTrusted && event.buttons !== 0 && (event.movementX || event.movementY)) input();
  }, options);
  addEventListener('quete:manche', (event) => {
    const { x, y } = (event as CustomEvent<{x: number; y: number}>).detail;
    if (Math.hypot(x, y) > 0.1) input();
  }, options);
  addEventListener('quete:frein', (event) => { if ((event as CustomEvent<boolean>).detail) input(); }, options);
  for (const action of ['quete:parler', 'quete:choix', 'quete:survol', 'quete:jour']) addEventListener(action, input, options);
  const visibility = () => usage.visibility(document.visibilityState === 'visible');
  document.addEventListener('visibilitychange', visibility, options);
  addEventListener('pagehide', () => usage.visibility(false), options);
  addEventListener('pageshow', visibility, options);
  addEventListener('blur', () => usage.visibility(false), options);
  addEventListener('focus', visibility, options);
  const timer = setInterval(usage.flush, FLUSH_MS);
  visibility();
  return {
    ready: usage.ready, error: usage.error,
    close() { control.abort(); clearInterval(timer); usage.close(); },
  };
}
