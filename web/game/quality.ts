// Les profils ne changent que le rendu, jamais les collisions ni les règles du jeu.
export type Quality = 'auto' | 'light';
export type RenderBudget = { shadows: boolean; pixelRatio: number };

const KEY = 'quete-dakwa:qualite';
const EVENT = 'quete:qualite';
let fallback: Quality = 'auto';

export function resolveQuality(query: string | null, saved: string | null): Quality {
  if (query === 'auto' || query === 'light') return query;
  return saved === 'light' ? 'light' : 'auto';
}

export function getQuality(): Quality {
  if (typeof window === 'undefined') return 'auto';
  let saved: string | null = fallback;
  try { saved = localStorage.getItem(KEY) ?? fallback; } catch { /* stockage refusé */ }
  return resolveQuality(new URLSearchParams(location.search).get('quality'), saved);
}

export function setQuality(quality: Quality) {
  fallback = quality;
  try { localStorage.setItem(KEY, quality); } catch { /* stockage refusé */ }
  const url = new URL(location.href);
  if (url.searchParams.has('quality')) {
    url.searchParams.delete('quality');
    history.replaceState(history.state, '', url);
  }
  dispatchEvent(new Event(EVENT));
}

export function watchQuality(change: () => void) {
  addEventListener(EVENT, change);
  addEventListener('storage', change);
  return () => { removeEventListener(EVENT, change); removeEventListener('storage', change); };
}

export function qualityHref(path: string, quality: Quality): string {
  const [base, search = ''] = path.split('?');
  const params = new URLSearchParams(search);
  params.set('quality', quality);
  return `${base}?${params}`;
}

export type SceneDetail = 'normal' | 'light' | 'minimum';

/** Ne modifie que les détails visibles, jamais les collisions ni les personnages de mission. */
export function sceneProfile(detail: SceneDetail, touch: boolean) {
  if (detail === 'minimum') return {
    viewDistance: 90, crowdDistance: 24, bonesNear: 4, bonesMax: 1,
    lodNear: 5, lodMid: 12, hideSmall: 40, hideTiny: 18,
  };
  if (detail === 'light' || touch) return {
    viewDistance: detail === 'light' ? 160 : 280,
    crowdDistance: detail === 'light' ? 36 : 55,
    bonesNear: detail === 'light' ? 7 : 10,
    bonesMax: detail === 'light' ? 3 : 6,
    lodNear: detail === 'light' ? 7 : 10,
    lodMid: detail === 'light' ? 22 : 32,
    hideSmall: detail === 'light' ? 75 : 125,
    hideTiny: detail === 'light' ? 30 : 55,
  };
  return { viewDistance: 690, crowdDistance: 90, bonesNear: 18, bonesMax: 16,
    lodNear: 14, lodMid: 45, hideSmall: 250, hideTiny: 90 };
}

/** En survol, conserver suffisamment de profondeur pour voir le sol ; paliers de 20 m. */
export function viewRange(base: number, cameraHeight: number) {
  const height = Number.isFinite(cameraHeight) ? Math.max(0, cameraHeight) : 0;
  return Math.max(base, Math.ceil(height * 1.8 / 20) * 20);
}

/** Un appareil particulièrement lent atteint directement le minimum. */
export function reduceSceneDetail(detail: SceneDetail, fps: number): SceneDetail {
  if (fps < 8) return 'minimum';
  if (detail === 'normal' && fps < 30) return 'light';
  if (detail === 'light' && fps < 15) return 'minimum';
  return detail;
}

/** Hystérésis : ne remonter que lorsque l’appareil garde une marge de débit. */
export function recoverSceneDetail(detail: SceneDetail, preferred: SceneDetail, fps: number): SceneDetail {
  if (fps < 52 || detail === preferred) return detail;
  if (detail === 'minimum') return 'light';
  return preferred === 'normal' ? 'normal' : detail;
}

export function recoverBudget(budget: RenderBudget, preferred: RenderBudget, fps: number, allowShadows: boolean): RenderBudget {
  if (fps < 52) return budget;
  if (budget.pixelRatio < preferred.pixelRatio) {
    return { ...budget, pixelRatio: Math.min(preferred.pixelRatio, budget.pixelRatio + 0.15) };
  }
  if (fps >= 58 && allowShadows && preferred.shadows && !budget.shadows) return { ...budget, shadows: true };
  return budget;
}

/** Une fenêtre masquée, non focalisée ou suspendue ne mesure pas ce que vit le joueur. */
export function isGameplaySample(visible: boolean, focused: boolean, ms: number) {
  return visible && focused && ms >= 3000 && ms < 12000;
}

/** Le mode léger réduit les pixels, le détail lointain et les squelettes animés, sans toucher au monde. */
export function renderProfile(quality: Quality, touch: boolean, dpr: number, shadowsParam: string | null) {
  const light = quality === 'light';
  const shadows = !light && !touch && shadowsParam !== '0';
  const ratio = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
  return {
    shadows,
    pixelRatio: Math.min(ratio, light ? 0.8 : touch ? 1 : shadows ? 1.25 : 1.5),
    antialias: !light && !touch,
    anisotropy: light ? 2 : touch ? 4 : 8,
    ...sceneProfile(light ? 'light' : 'normal', touch),
  };
}

/** Baisse par paliers, jamais à la hausse, après plusieurs secondes de lenteur au premier plan. */
export function reduceBudget(budget: RenderBudget, fps: number, forceShadows = false): RenderBudget {
  if (fps < 45 && budget.shadows && !forceShadows) return { ...budget, shadows: false };
  if (fps < 30 && budget.pixelRatio > 0.65) return { ...budget, pixelRatio: Math.max(0.65, budget.pixelRatio - 0.15) };
  return budget;
}
