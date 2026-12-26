// Histoire à pied : trois petits services dans le quartier.
// Personnages et dialogues ARTISTIC (fiction, aucun commerce réel). Montants en francs CFA, fictifs.
import { t } from './lang.ts';

export type Line = { voice: string; text: string; choices?: { label: string; go: () => Line | null }[] };
export type Step = 'offre' | 'livraison' | 'panier-offre' | 'panier-retour' | 'eau-offre' | 'eau-achat' | 'eau-retour' | 'fini-v2';
const STEPS: Step[] = ['offre', 'livraison', 'panier-offre', 'panier-retour', 'eau-offre', 'eau-achat', 'eau-retour', 'fini-v2'];
type State = { step: Step; money: number; rode: boolean };
export type Hud = { money: number; objective: string; info?: string };

const KEY = 'quete-dakwa:mission';
const START: State = { step: 'offre', money: 1000, rode: false };
export const SELLER = 'Vendeuse de plantain', RIDER = 'Benskineur', CLIENT = 'Client', LOADER = 'Chargeur', WATER = "Vendeuse d'eau";

function load(): State {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!data || !Number.isSafeInteger(data.money) || data.money < 0) return { ...START };
    // Les anciennes parties terminées reprennent au nouveau chapitre, sans
    // remettre l'argent à zéro ni verser à nouveau la première récompense.
    const step = data.step === 'fini' ? 'panier-offre' : data.step;
    return STEPS.includes(step) ? { step, money: data.money, rode: data.rode === true } : { ...START };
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
    if (state.step === 'panier-offre') return t('Reparlez au client : il a un service à demander.', 'Speak to the customer again: he needs a favour.');
    if (state.step === 'panier-retour') return t('Rapportez le panier à la vendeuse de plantain.', 'Return the basket to the plantain seller.');
    if (state.step === 'eau-offre') return t('Allez voir le chargeur près des taxis.', 'Meet the park tout by the taxis.');
    if (state.step === 'eau-achat') return t("Achetez deux bouteilles chez la vendeuse d'eau.", 'Buy two bottles from the water seller.');
    if (state.step === 'eau-retour') return t('Rapportez les bouteilles au chargeur.', 'Bring the bottles back to the park tout.');
    return t('Les trois services sont terminés. Explorez Akwa !', 'All three errands are finished. Explore Akwa!');
  }

  function hud() {
    const n = state.step === 'offre' || state.step === 'livraison' ? 1 :
      state.step.startsWith('panier-') ? 2 : 3;
    onHud({ money: state.money, objective: objective(), info: state.step === 'fini-v2' ?
      t('3 missions terminées', '3 missions completed') : t('Mission ' + n + '/3', 'Mission ' + n + '/3') });
  }

  function change(next: Partial<State>) {
    Object.assign(state, next);
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* stockage refusé */ }
    hud();
  }

  function transition(expected: Step, next: Step, delta = 0) {
    if (state.step !== expected || !Number.isSafeInteger(state.money + delta) || state.money + delta < 0) return false;
    change({ step: next, money: state.money + delta });
    return true;
  }

  const subtitle = (fr: string, en: string): Line => ({ voice: '', text: t(fr, en) });

  const pay = (price: number) => () => {
    if (state.step !== 'livraison' || state.rode || state.money < price) return null;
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
          { label: t("D'accord, je m'en occupe", 'OK, I will take care of it'), go: () => { if (!transition('offre', 'livraison')) return null; return { voice: 'dlg_mis_02', text: t('Merci ! Suis le repère. Si tu es pressé, le benskineur est juste à côté.', 'Thank you! Follow the marker. If you are in a hurry, the bike taxi rider is right next door.') }; } },
          { label: t('Pas maintenant', 'Not now'), go: () => ({ voice: 'dlg_mis_03', text: t('Pas de souci. Repasse quand tu veux.', 'No problem. Come back whenever you like.') }) },
        ],
      };
    }
    if (role === SELLER && state.step === 'livraison') return { voice: 'dlg_mis_04', text: t('Le client attend toujours. Fais attention au paquet.', 'The customer is still waiting. Careful with the parcel.') };
    if (role === SELLER && state.step === 'panier-retour') return {
      ...subtitle('Ah, tu as ramené mon panier ! Avec les clients qui arrivent, je le cherchais déjà.', 'Ah, you brought my basket back! With customers arriving, I was already looking for it.'),
      choices: [{ label: t('Voici le panier', 'Here is the basket'), go: () =>
        transition('panier-retour', 'eau-offre', 400) ?
          subtitle("Merci, voici tes 400 francs. Le chargeur des taxis m'a parlé d'un autre petit service. Va le voir.", "Thanks, here are your 400 francs. The park tout mentioned another small favour. Go see him.") : null }],
    };
    if (role === LOADER) {
      if (state.step === 'eau-offre') return {
        ...subtitle("Le soleil ne blague pas aujourd'hui. Les chauffeurs attendent depuis un moment. Peux-tu nous rapporter deux bouteilles d'eau ? Je te donne 700 francs au retour, achat compris.", "The sun is no joke today. The drivers have been waiting a while. Can you bring us two bottles of water? I'll give you 700 francs when you return, including the cost."),
        choices: [
          { label: t('Je vais chercher l’eau', 'I will get the water'), go: () => transition('eau-offre', 'eau-achat') ?
            subtitle("La vendeuse d'eau est dans le quartier, suis le repère.", "The water seller is in the neighbourhood, follow the marker.") : null },
          { label: t('Pas maintenant', 'Not now'), go: () => subtitle('On se retrouve ici.', 'See you back here.') },
        ],
      };
      if (state.step === 'eau-achat') return subtitle("On t'attend ici. Deux bouteilles, bien fraîches si possible !", "We'll wait here. Two bottles, cold if possible!");
      if (state.step === 'eau-retour') return {
        ...subtitle("Ah, l'eau ! Tu nous sauves de cette chaleur.", "Ah, water! You're saving us from this heat."),
        choices: [{ label: t('Remettre les deux bouteilles', 'Hand over both bottles'), go: () =>
          transition('eau-retour', 'fini-v2', 700) ?
            subtitle("Merci ! Voici 700 francs, comme promis. Tu connais maintenant les gens du quartier.", "Thank you! Here are 700 francs as promised. Now you know the people in the neighbourhood.") : null }],
      };
    }
    if (role === WATER && state.step === 'eau-achat') {
      const buy = (price: number) => () => {
        if (state.money < price) return subtitle("Il te manque un peu d'argent pour les deux bouteilles.", "You are a little short for both bottles.");
        return transition('eau-achat', 'eau-retour', -price) ?
          subtitle('Tiens, deux bouteilles bien fraîches !', 'Here you go, two nice cold bottles!') : null;
      };
      return {
        ...subtitle("Deux bouteilles ? Ça fait 200 francs.", "Two bottles? That's 200 francs."),
        choices: [
          { label: t('Payer 200 francs', 'Pay 200 francs'), go: buy(200) },
          { label: t('150 francs les deux ?', '150 francs for both?'), go: () => ({
            ...subtitle("Bon, pour les chauffeurs je te fais 150. Mais c'est juste aujourd'hui !", "Alright, 150 for the drivers. But just for today!"),
            choices: [
              { label: t('Payer 150 francs', 'Pay 150 francs'), go: buy(150) },
              { label: t('Revenir plus tard', 'Come back later'), go: () => null },
            ],
          }) },
        ],
      };
    }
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
            if (!transition('livraison', 'panier-offre', 1500)) return null;
            return { voice: 'dlg_mis_11', text: t('Merci beaucoup. Tenez, 1 500 francs. Saluez-la pour moi.', 'Thank you very much. Here, 1,500 francs. Say hello to her for me.') };
          } }],
        };
      }
      if (state.step === 'panier-offre') return {
        ...subtitle("Attends un peu ! La vendeuse va avoir besoin de son panier pour ses prochaines commandes. Tu peux le lui rapporter ? Elle t'a réservé 400 francs.", "Wait a second! The seller will need her basket for the next orders. Can you take it back? She has set aside 400 francs for you."),
        choices: [
          { label: t("Je lui rapporte", "I'll take it back"), go: () => transition('panier-offre', 'panier-retour') ?
            subtitle('Merci ! Tu connais le chemin maintenant.', 'Thanks! You know the way now.') : null },
          { label: t('Plus tard', 'Later'), go: () => subtitle('D’accord, je garde le panier ici.', 'Alright, I will keep the basket here.') },
        ],
      };
      if (state.step === 'panier-retour') return subtitle('Le panier doit retourner chez la vendeuse.', 'The basket needs to go back to the seller.');
      return { voice: 'dlg_mis_12', text: t('Les plantains sont parfaits. Bonne journée !', 'The plantains are perfect. Have a nice day!') };
    }
    return null;
  }

  return {
    line,
    hud,
    /** Personne à rejoindre pour avancer. */
    target: () => ({
      offre: SELLER, livraison: CLIENT, 'panier-offre': CLIENT,
      'panier-retour': SELLER, 'eau-offre': LOADER, 'eau-achat': WATER,
      'eau-retour': LOADER, 'fini-v2': null,
    }[state.step]),
  };
}
