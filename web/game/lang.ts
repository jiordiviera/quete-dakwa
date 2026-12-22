// Langue du jeu : français ou anglais. Les voix restent en français, le texte anglais sert de sous-titres.
export type Lang = 'fr' | 'en';
const KEY = 'quete-dakwa:langue';
const EVENT = 'quete:langue';

/** Choix enregistré, sinon ?lang=, sinon la langue du navigateur. */
export function getLang(): Lang {
  if (typeof window === 'undefined') return 'fr';
  const asked = new URLSearchParams(location.search).get('lang');
  let saved: string | null = null;
  try { saved = localStorage.getItem(KEY); } catch { /* stockage refusé */ }
  const lang = asked ?? saved ?? navigator.language.slice(0, 2);
  return lang === 'fr' ? 'fr' : 'en';
}

export function setLang(lang: Lang) {
  try { localStorage.setItem(KEY, lang); } catch { /* stockage refusé */ }
  // ?lang= primerait sur le choix : on le retire de l'adresse
  const url = new URL(location.href);
  url.searchParams.delete('lang');
  history.replaceState(history.state, '', url);
  dispatchEvent(new Event(EVENT));
}

export function watchLang(change: () => void) {
  addEventListener(EVENT, change);
  return () => removeEventListener(EVENT, change);
}

export const t = (fr: string, en: string) => (getLang() === 'en' ? en : fr);
export const num = (n: number) => n.toLocaleString(getLang() === 'en' ? 'en-US' : 'fr-FR');

// Sous-titres anglais des phrases enregistrées (audio/scripts/catalogue.json)
export const SUBTITLES: Record<string, string> = {
  dlg_taxi_01: 'Boss, where are you heading? Just hop in, I go past Ndokoti.',
  dlg_taxi_02: 'Hey man, I was here before you! Move your stuff.',
  dlg_taxi_03: 'Deïdo, Deïdo, Deïdo! One seat, only one seat!',
  dlg_taxi_04: 'Hey! Did you buy your licence at the market or what?',
  dlg_taxi_05: 'Bonanjo for two hundred? In this traffic? Add a little, my brother.',
  dlg_vend_01: 'My dear, come and see the safous, they are nice and ripe today.',
  dlg_vend_02: 'Plantain, hot plantain! With plums, it is three hundred.',
  dlg_vend_03: 'My friend, what do I earn at that price? Fine, take it, only because it is you.',
  dlg_vend_04: 'Iced water! Iced water! One hundred francs, one hundred francs!',
  dlg_vend_05: 'No small change? Wait, I will ask my neighbour.',
};

export const ROLES: Record<string, string> = {
  'Vendeuse de fruits': 'Fruit seller',
  'Vendeuse de plantain': 'Plantain seller',
  "Vendeuse d'eau": 'Water seller',
  Taximan: 'Taxi driver',
  Chargeur: 'Park tout',
  Benskineur: 'Bike taxi rider',
  Client: 'Customer',
};
export const role = (name: string) => (getLang() === 'en' ? ROLES[name] ?? name : name);
