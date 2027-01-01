type Quality = 'auto' | 'light';
type StartupFailure = 'webgl' | 'context-lost' | 'load' | 'timeout';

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
  if (!getAnalyticsConsent() || location.origin !== "https://akwa.jiordiviera.me") return;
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
    if (ready && visible && playing && !closed && !failed) {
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

