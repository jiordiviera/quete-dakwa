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
    crowdDistance: light ? 55 : 90,
    bonesNear: light ? 10 : 18,
    bonesMax: light ? 5 : 16,
    lodNear: light ? 9 : 14,
    lodMid: light ? 28 : 45,
    hideSmall: light ? 150 : 250,
    hideTiny: light ? 55 : 90,
  };
}

/** Baisse par paliers, jamais à la hausse, après plusieurs secondes de lenteur au premier plan. */
export function reduceBudget(budget: RenderBudget, fps: number, forceShadows = false): RenderBudget {
  if (fps < 45 && budget.shadows && !forceShadows) return { ...budget, shadows: false };
  if (fps < 30 && budget.pixelRatio > 0.65) return { ...budget, pixelRatio: Math.max(0.65, budget.pixelRatio - 0.15) };
  return budget;
}
