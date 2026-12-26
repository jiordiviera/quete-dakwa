// Première mission : porter une commande à l'autre bout du quartier.
// Personnages et dialogues ARTISTIC (fiction, aucun commerce réel). Montants en francs CFA, fictifs.
import { t } from './lang';

export type Line = { voice: string; text: string; choices?: { label: string; go: () => Line | null }[] };
export type Step = 'offre' | 'livraison' | 'fini';
type State = { step: Step; money: number; rode: boolean };
export type Hud = { money: number; objective: string; info?: string };

const KEY = 'quete-dakwa:mission';
const START: State = { step: 'offre', money: 1000, rode: false };
export const SELLER = 'Vendeuse de plantain', RIDER = 'Benskineur', CLIENT = 'Client';

function load(): State {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return data && ['offre', 'livraison', 'fini'].includes(data.step) && Number.isFinite(data.money) ? data : { ...START };
  } catch {
    return { ...START };
  }
}

export const clearMission = () => {
  try { localStorage.removeItem(KEY); } catch { /* stockage refusé */ }
};

export function createMission(onHud: (hud: Hud) => void, ride: () => void) {
  const state = load();

  function objective() {
    if (state.step === 'offre') return t('Parlez à la vendeuse de plantain', 'Talk to the plantain seller');
    if (state.step === 'livraison') return t('Portez le paquet au client (à pied ou en benskin)', 'Take the parcel to the customer (on foot or by bike taxi)');
    return t('Commande livrée. Promenez-vous dans Akwa.', 'Order delivered. Take a walk around Akwa.');
  }

  function change(next: Partial<State>) {
    Object.assign(state, next);
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* stockage refusé */ }
    onHud({ money: state.money, objective: objective() });
  }

  const pay = (price: number) => () => {
    change({ money: state.money - price, rode: true });
    ride();
    return null;
  };

  /** Réplique liée à la mission, ou null : la personne dit alors ses phrases habituelles. */
  function line(role: string): Line | null {
    if (role === SELLER && state.step === 'offre') {
      return {
        voice: 'dlg_mis_01', text: t("Tu as deux minutes ? Un client attend son paquet de plantains mûrs plus bas. Moi je ne peux pas laisser mon étal. Il te donne 1 500 francs à l'arrivée.", 'Got two minutes? A customer down the street is waiting for a parcel of ripe plantains. I cannot leave my stall. He will give you 1,500 francs on arrival.'),
        choices: [
          { label: t("D'accord, je m'en occupe", 'OK, I will take care of it'), go: () => { change({ step: 'livraison' }); return { voice: 'dlg_mis_02', text: t('Merci ! Suis le repère. Si tu es pressé, le benskineur est juste à côté.', 'Thank you! Follow the marker. If you are in a hurry, the bike taxi rider is right next door.') }; } },
          { label: t('Pas maintenant', 'Not now'), go: () => ({ voice: 'dlg_mis_03', text: t('Pas de souci. Repasse quand tu veux.', 'No problem. Come back whenever you like.') }) },
        ],
      };
    }
    if (role === SELLER && state.step === 'livraison') return { voice: 'dlg_mis_04', text: t('Le client attend toujours. Fais attention au paquet.', 'The customer is still waiting. Careful with the parcel.') };
    if (role === RIDER) {
      if (state.step !== 'livraison' || state.rode) return { voice: 'dlg_mis_05', text: t('On va où ? Reviens me voir quand tu as une course.', 'Where to? Come and see me when you need a ride.') };
      return {
        voice: 'dlg_mis_06', text: t("Jusqu'au client ? C'est 300 francs.", 'To the customer? That is 300 francs.'),
        choices: [
          { label: t('300 francs, on y va', '300 francs, let us go'), go: pay(300) },
          { label: t('200 francs ?', '200 francs?'), go: () => ({ voice: 'dlg_mis_07', text: t('Avec la circulation de midi ? 250, dernier prix.', 'In the midday traffic? 250, last price.'), choices: [
            { label: t('Ça marche pour 250', 'Deal at 250'), go: pay(250) },
            { label: t('Je marche', 'I will walk'), go: () => ({ voice: 'dlg_mis_08', text: t('Comme tu veux. Courage avec le soleil !', 'As you like. Good luck in that sun!') }) },
          ] }) },
        ],
      };
    }
    if (role === CLIENT) {
      if (state.step === 'offre') return { voice: 'dlg_mis_09', text: t("J'attends une commande... Ce n'est pas vous ?", 'I am waiting for an order... Is that not you?') };
      if (state.step === 'livraison') {
        return {
          voice: 'dlg_mis_10', text: t('Ah, mes plantains !', 'Ah, my plantains!'),
          choices: [{ label: t('Voici votre paquet', 'Here is your parcel'), go: () => {
            change({ step: 'fini', money: state.money + 1500 });
            return { voice: 'dlg_mis_11', text: t('Merci beaucoup. Tenez, 1 500 francs. Saluez-la pour moi.', 'Thank you very much. Here, 1,500 francs. Say hello to her for me.') };
          } }],
        };
      }
      return { voice: 'dlg_mis_12', text: t('Les plantains sont parfaits. Bonne journée !', 'The plantains are perfect. Have a nice day!') };
    }
    return null;
  }

  return {
    line,
    hud: () => onHud({ money: state.money, objective: objective() }),
    /** Personne à rejoindre pour avancer. */
    target: () => (state.step === 'offre' ? SELLER : state.step === 'livraison' ? CLIENT : null),
  };
}
