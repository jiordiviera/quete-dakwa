// Première mission : porter une commande à l'autre bout du quartier.
// Personnages et dialogues ARTISTIC (fiction, aucun commerce réel). Montants en francs CFA, fictifs.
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

export const clearMission = () => localStorage.removeItem(KEY);

export function createMission(onHud: (hud: Hud) => void, ride: () => void) {
  const state = load();

  function objective() {
    if (state.step === 'offre') return 'Parlez à la vendeuse de plantain';
    if (state.step === 'livraison') return 'Portez le paquet au client (à pied ou en benskin)';
    return 'Commande livrée. Promenez-vous dans Akwa.';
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
        voice: 'dlg_mis_01', text: "Tu as deux minutes ? Un client attend son paquet de plantains mûrs plus bas. Moi je ne peux pas laisser mon étal. Il te donne 1 500 francs à l'arrivée.",
        choices: [
          { label: "D'accord, je m'en occupe", go: () => { change({ step: 'livraison' }); return { voice: 'dlg_mis_02', text: 'Merci ! Suis le repère. Si tu es pressé, le benskineur est juste à côté.' }; } },
          { label: 'Pas maintenant', go: () => ({ voice: 'dlg_mis_03', text: 'Pas de souci. Repasse quand tu veux.' }) },
        ],
      };
    }
    if (role === SELLER && state.step === 'livraison') return { voice: 'dlg_mis_04', text: 'Le client attend toujours. Fais attention au paquet.' };
    if (role === RIDER) {
      if (state.step !== 'livraison' || state.rode) return { voice: 'dlg_mis_05', text: 'On va où ? Reviens me voir quand tu as une course.' };
      return {
        voice: 'dlg_mis_06', text: "Jusqu'au client ? C'est 300 francs.",
        choices: [
          { label: '300 francs, on y va', go: pay(300) },
          { label: '200 francs ?', go: () => ({ voice: 'dlg_mis_07', text: 'Avec la circulation de midi ? 250, dernier prix.', choices: [
            { label: 'Ça marche pour 250', go: pay(250) },
            { label: 'Je marche', go: () => ({ voice: 'dlg_mis_08', text: 'Comme tu veux. Courage avec le soleil !' }) },
          ] }) },
        ],
      };
    }
    if (role === CLIENT) {
      if (state.step === 'offre') return { voice: 'dlg_mis_09', text: "J'attends une commande... Ce n'est pas vous ?" };
      if (state.step === 'livraison') {
        return {
          voice: 'dlg_mis_10', text: 'Ah, mes plantains !',
          choices: [{ label: 'Voici votre paquet', go: () => {
            change({ step: 'fini', money: state.money + 1500 });
            return { voice: 'dlg_mis_11', text: 'Merci beaucoup. Tenez, 1 500 francs. Saluez-la pour moi.' };
          } }],
        };
      }
      return { voice: 'dlg_mis_12', text: 'Les plantains sont parfaits. Bonne journée !' };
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
