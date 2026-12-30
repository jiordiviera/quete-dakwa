// Une journée de benskineur : conduire, prendre des clients, négocier, verser le soir.
// Personnages, prix et dialogues ARTISTIC (fiction). Destinations : lieux nommés d'OpenStreetMap (VERIFIED).
import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import type { Dialogue } from './interact';
import { num, t } from './lang.ts';
import type { Hud } from './mission';
import { createPotholes, roughness } from './potholes.ts';
import { freshAccidents, impactConsequence, immobilized, readAccidents, tickAccidents } from './accidents.ts';
import { BIKE_MAX, driveSpeed, type Point2 } from './movement.ts';
import type { createWalk } from './walk';

import {
  bargain, CLASSIC_DAY, COMMISSION, CONTRACT_PRICE, contractActive, contractTransition,
  dayAction, OWNER_DUE, profiles, quote, readBank, readTour, ridePayment, settleDay, TOUR_DAY, WAIT_SECONDS,
  type Contract, type ContractEvent, type DayEnd, type Profile, type TourSave,
} from './shiftRules.ts';
import { streetRoutes } from './streetRoute.ts';

export type { DayEnd } from './shiftRules.ts';
type District = {
  roads: { name: string | null; oneway?: string | null; width: number; coords: [number, number][] }[];
  pois: { name: string | null; x: number; y: number }[];
};
type Events = {
  onDialogue: (dialogue: Dialogue | null) => void;
  onHud: (hud: Hud) => void;
  onGoal: (goal: { distance: number; angle: number } | null) => void;
  onDayEnd: (end: DayEnd | null) => void;
};
type Spot = { position: THREE.Vector3; stop: Point2 & { direction?: Point2 }; id: number; name: string };
type Client = {
  root: THREE.Object3D; mixer: THREE.AnimationMixer; sign: THREE.Object3D; spot: Spot;
  profile: Profile; merchant: boolean;
};
type Ride = { to: Spot; price: number; comfort: number; left: number; profile: Profile };
type Choice = { label: string; go: () => void };

const KEY = 'quete-dakwa:benskin';
const TOUR_KEY = 'quete-dakwa:benskin-tour';
const FUEL = 0.25;        // F CFA d'essence par mètre
const BIKE_RADIUS = .43;
const BIKE_OFFSETS = [-.61, 0, .61];
const REACH = 4, STOPPED = 1.2, CONTRACT_STOP = 3.4, WAIT_AREA = 6;
const START = { x: 80, z: -118.5 };

const francs = (n: number) => `${num(n)} F`;
const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];

function load(key: string): unknown {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; }
}

function store(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* stockage refusé */ }
}

/** Points au bord des rues, là où une moto peut s'arrêter. */
function roadside(district: District, walk: Awaited<ReturnType<typeof createWalk>>) {
  const spots: Spot[] = [];
  for (const road of district.roads) {
    for (let i = 1; i < road.coords.length; i++) {
      const [ax, ay] = road.coords[i - 1], [bx, by] = road.coords[i];
      const length = Math.hypot(bx - ax, by - ay);
      if (length <= 6) continue;
      const tx = (bx - ax) / length, tz = (ay - by) / length;
      const dir = road.oneway === 'yes' ? 1 : road.oneway === '-1' ? -1 : 0;
      const direction = dir ? { x: tx * dir, z: tz * dir } : undefined;
      for (let d = 6; d < length; d += 12) {
        for (const side of [-1, 1]) {
          const nx = tz * side, nz = -tx * side;
          const off = road.width / 2 + .5;
          const x = ax + tx * d + nx * off, z = -ay + tz * d + nz * off;
          if (Math.hypot(x, z) >= 190 || !walk.collision.clearFixed({ x, z }, .4)) continue;

          // Réserver un arrêt côté chaussée et une approche dans l'axe de la rue.
          const inset = .5 + Math.min(1.25, road.width / 2);
          const stopX = x - nx * inset, stopZ = z - nz * inset;
          const clear = (offset: number) => {
            const px = stopX + tx * offset, pz = stopZ + tz * offset;
            // Enveloppe de la moto, avec marge entre les échantillons espacés de 50 cm.
            return walk.collision.clearFixed({ x: px, z: pz }, BIKE_RADIUS + BIKE_OFFSETS[2] + .4)
              && !walk.blocked(px + nx * .65, pz + nz * .65)
              && !walk.blocked(px - nx * .65, pz - nz * .65);
          };
          if (!clear(0)) continue;
          const approach = (direction: number) => {
            for (let step = .5; step <= 4; step += .5) if (!clear(step * direction)) return false;
            return true;
          };
          if (!approach(-1) && (d + 4 > length || !approach(1))) continue;
          spots.push({ position: new THREE.Vector3(x, walk.ground(x, z), z),
            stop: { x: stopX, z: stopZ, direction }, id: spots.length, name: road.name ?? '' });
        }
      }
    }
  }
  return spots;
}

export function createShift(
  characters: GLTF[], moto: THREE.Object3D, loaded: THREE.Object3D, district: District, walk: Awaited<ReturnType<typeof createWalk>>,
  camera: THREE.PerspectiveCamera, events: Events, signal: AbortSignal, long = false,
) {
  const spots = roadside(district, walk);
  // destinations : le bord de rue le plus proche d'un lieu nommé
  const places: Spot[] = district.pois.filter((p) => p.name).flatMap((p) => {
    const at = new THREE.Vector3(p.x, 0, -p.y);
    const near = spots.reduce<Spot | undefined>((a, b) => (!a || b.position.distanceTo(at) < a.position.distanceTo(at) ? b : a), undefined);
    return near && near.position.distanceTo(at) < 30 ? [{ ...near, name: p.name! }] : [];
  });

  const limit = long ? TOUR_DAY : CLASSIC_DAY;
  const clearRoute = (p: Point2) => walk.collision.clearFixed(p, .85)
    && [[.56, 0], [-.56, 0], [0, .56], [0, -.56]].every(([x, z]) => !walk.blocked(p.x + x, p.z + z));
  const routes = streetRoutes(district.roads, spots.map((s) => s.stop), clearRoute, START);
  const fromStart = routes.from(spots.length);
  const reachable = spots.filter((s) => Number.isFinite(fromStart.metres(s.id)));
  // Le contrat utilise le même filtre d'arrêts et le même réseau pour chaque branche.
  function chooseCircuit() {
    const rank = (field: ReturnType<typeof routes.from>, metres: number, excluded: Spot[], minimum = 37) =>
      reachable.filter((s) => Number.isFinite(field.metres(s.id)) && field.metres(s.id) >= minimum
        && excluded.every((other) => s.position.distanceTo(other.position) > 24))
        .sort((a, b) => Math.abs(field.metres(a.id) - metres) - Math.abs(field.metres(b.id) - metres) || a.id - b.id);

    for (const pickup of rank(fromStart, 37, [], 12).slice(0, 8)) {
      const back = routes.toward(pickup.id);
      const canReturn = (s: Spot) => Number.isFinite(back.metres(s.id));
      for (const supplier of rank(routes.from(pickup.id), 65, [pickup]).filter(canReturn).slice(0, 5)) {
        const fromSupplier = routes.from(supplier.id);
        for (const backup of rank(fromSupplier, 54, [pickup, supplier]).filter(canReturn).slice(0, 5)) {
          const fromBackup = routes.from(backup.id);
          const delivery = rank(fromSupplier, 95, [pickup, supplier, backup]).find((s) =>
            canReturn(s) && fromBackup.metres(s.id) >= 30 && fromBackup.metres(s.id) < 230);
          if (delivery) return { pickup, supplier, backup, delivery };
        }
      }
    }
    return null;
  }
  const circuit = long ? chooseCircuit() : null;
  const circuitId = circuit ? Object.values(circuit).map(({ stop }) => `${stop.x.toFixed(2)},${stop.z.toFixed(2)}`).join(';') : '';
  const regularSpots = reachable.length ? reachable : spots;
  const classicBank = load(KEY);
  const tourData = long ? load(TOUR_KEY) : null;
  const resumed = long ? readTour(tourData, circuitId, (i) => regularSpots.some((s) => s.id === i)) : null;

  const object = new THREE.Group();
  const bike = new THREE.Group();
  // deux modèles superposés : seul, ou avec le client à l'arrière
  const [solo, duo] = [moto, loaded].map((model) => {
    const body = model.clone();
    body.position.set(0, 0, 0);
    body.quaternion.identity();
    body.userData = {};
    body.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.frustumCulled = false; });
    bike.add(body);
    return body;
  });
  object.add(bike);
  const potholes = createPotholes(district.roads, walk, START, spots.map(s => s.stop));
  object.add(potholes.object);
  const driven: Point2[] = [];
  let jolt = 0;

  const marker = new THREE.OctahedronGeometry(0.22);
  const yellow = new THREE.MeshBasicMaterial({ color: '#E8B92E' });
  const green = new THREE.MeshBasicMaterial({ color: '#61B394' });
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 30, 10, 1, true),
    new THREE.MeshBasicMaterial({ color: '#E8B92E', transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }));
  object.add(beacon);

  let save = readBank(long ? tourData : classicBank);
  let clients: Client[] = [];
  let speed = 0, heading = 0, time = 0, earned = 0, fuel = 0, rides = 0;
  let accidents = freshAccidents();
  let end: DayEnd | null = null;
  let ride: Ride | null = null;
  let contract: Contract = 'available';
  let wait = 0, checkpointIn = 0, profileIndex = 0;
  let talk: { choices: Choice[]; cancel?: () => void; refresh?: () => void } | null = null;
  let noteLeft = 0, shownHud = '', shownGoal = '';
  let routeTarget: Spot | null = null, field: ReturnType<typeof routes.toward> | null = null;
  let guide: Point2 | null = null, guideIn = 0;
  const keys = new Set<string>();
  let braking = false;
  let stick = { x: 0, y: 0 };

  function checkpoint() {
    if (!long) return;
    const state: TourSave = {
      ...save, version: 1, circuit: circuitId, time, earned, fuel, rides, wait, contract, end, accidents,
      pose: { x: bike.position.x, z: bike.position.z, heading },
      ride: ride && { stop: ride.to.id, profile: ride.profile.id, price: ride.price, comfort: ride.comfort, left: ride.left },
    };
    store(TOUR_KEY, state);
    checkpointIn = 3;
  }

  const say = (speaker: string, text: string, seconds = 4) => {
    events.onDialogue({ speaker, text, hint: '' });
    noteLeft = seconds;
  };
  const rider = () => t('Client', 'Passenger');
  const merchant = () => t('Commerçant', 'Shopkeeper');
  const profileName = (profile: Profile) => {
    if (profile.id === 'rushed') return t('Client pressé', 'Passenger in a hurry');
    if (profile.id === 'careful') return t('Client prudent', 'Passenger who values comfort');
    return rider();
  };
  const choice = (fr: string, en: string, go: () => void): Choice => ({ label: t(fr, en), go });
  function open(speaker: string, text: string, choices: Choice[], cancel?: () => void, refresh?: () => void) {
    speed = 0;
    talk = { choices, cancel, refresh };
    noteLeft = 0;
    events.onDialogue({ speaker, text, hint: t('Choisissez au clavier ou à l’écran', 'Choose with the keyboard or on screen'),
      choices: choices.map((c) => c.label) });
  }

  function addClient(spot: Spot, special: boolean) {
    const gltf = pick(characters);
    const root = cloneSkeleton(gltf.scene);
    root.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.frustumCulled = false; });
    root.position.copy(spot.position);
    const mixer = new THREE.AnimationMixer(root);
    const idle = mixer.clipAction(gltf.animations.find((c) => c.name === 'idle')!);
    idle.time = Math.random() * 2;
    idle.play();
    const sign = new THREE.Mesh(marker, special ? green : yellow);
    sign.position.copy(spot.position).y += 2.4;
    object.add(root, sign);
    const profile = special ? profiles[0] : profiles[profileIndex++ % profiles.length];
    clients.push({ root, mixer, sign, spot, profile, merchant: special });
  }

  function spawn() {
    if (time >= limit) return;
    if (circuit && contract === 'available' && !clients.some((c) => c.merchant)) addClient(circuit.pickup, true);
    while (clients.length < 3) {
      const free = regularSpots.filter((s) => s.position.distanceTo(bike.position) > 25
        && clients.every((c) => c.spot.position.distanceTo(s.position) > 40));
      const near = free.filter((s) => s.position.distanceTo(bike.position) < 70);
      const spot = pick(!clients.length && near.length ? near : free);
      if (!spot) return;
      addClient(spot, false);
    }
  }

  function remove(client: Client) {
    client.mixer.stopAllAction();
    object.remove(client.root, client.sign);
    clients = clients.filter((c) => c !== client);
  }
  const clearClients = () => clients.slice().forEach(remove);

  function offer(client: Client) {
    const from = client.spot;
    const network = routes.from(from.id);
    const trip = (s: Spot) => reachable.length ? network.metres(s.id) : from.position.distanceTo(s.position);
    const to = pick(places.filter((p) => trip(p) > 60 && trip(p) < 300))
      ?? pick(regularSpots.filter((s) => trip(s) > 25 && trip(s) < Infinity));
    const profile = client.profile;
    const leave = (text: string) => {
      talk = null; remove(client); spawn(); say(profileName(profile), text);
    };
    if (!to) {
      leave(t('Je vais attendre ici.', 'I will wait here.'));
      return;
    }
    const distance = trip(to);
    const { first, cap } = quote(profile, distance, Math.random());
    const decline = () => leave(t('Bonne journée alors.', 'Have a good day then.'));
    const take = (price: number) => () => {
      ride = { to, price, comfort: 100, left: Math.round(distance / 4.5) + profile.seconds, profile };
      clearClients();
      talk = null;
      say(profileName(profile), t(`On y va pour ${francs(price)}.`, `Deal, ${francs(price)}.`));
      checkpoint();
    };
    const ask = (price: number) => () => {
      const reply = bargain(profile, price, cap);
      if (reply === 'accept') take(price)();
      else if (reply === 'leave') leave(profile.id === 'rushed'
        ? t('Je n’ai plus le temps de discuter. Je prends une autre moto.', 'No time to haggle. I will take another bike.')
        : t('C’est trop pour moi. Je prends une autre moto.', 'That is too much for me. I will take another bike.'));
      else counter();
    };
    function counter() {
      open(profileName(profile), t(`C’est trop. ${francs(cap)}, pas plus.`, `Too much. ${francs(cap)}, no more.`), [
        choice(`D’accord, ${francs(cap)}`, `OK, ${francs(cap)}`, take(cap)),
        choice('Non, je passe', 'I will pass', decline),
      ], decline, counter);
    }
    function initial() {
      const where = to.name || t('un carrefour', 'a junction'), metres = Math.round(distance / 10) * 10;
      const priority = profile.id === 'rushed'
        ? t('Je suis pressé : +150 F à l’heure, avec au moins 50 % de confort.', 'I am in a hurry: +150 F on time, with at least 50% comfort.')
        : profile.id === 'careful'
          ? t('Je paie +200 F pour 90 % de confort. Prends ton temps.', 'I pay +200 F for 90% comfort. Take your time.')
          : t('À l’heure et avec 80 % de confort, je rajoute 100 F.', 'On time and with 80% comfort, I will add 100 F.');
      open(profileName(profile), t(`${where}, environ ${metres} m. ${francs(first)}. `, `${where}, about ${metres} m. ${francs(first)}. `) + priority, [
        choice(`Ça marche : ${francs(first)}`, `Deal: ${francs(first)}`, take(first)),
        choice(`Plutôt ${francs(first + 100)}`, `How about ${francs(first + 100)}`, ask(first + 100)),
        choice(`Plutôt ${francs(first + 200)}`, `How about ${francs(first + 200)}`, ask(first + 200)),
        choice('Laisser passer', 'Pass', decline),
      ], decline, initial);
    }
    initial();
  }

  function arrive() {
    if (!ride) return;
    const { price, comfort, left, profile } = ride;
    const { tip, cut, total } = ridePayment(profile, price, comfort, left);
    earned += total;
    rides++;
    ride = null;
    say(profileName(profile), cut ? t(`Trop de secousses : ${francs(total)} après ${francs(cut)} de retenue.`, `Too bumpy: ${francs(total)} after a ${francs(cut)} deduction.`)
      : tip ? t(`${francs(price)} pour la course, ${francs(tip)} en plus.`, `${francs(price)} fare, ${francs(tip)} extra.`)
        : t(`Course réglée : ${francs(price)}. ${profile.timed && left <= 0 ? 'Délai du pourboire dépassé.' : 'Confort insuffisant pour le pourboire.'}`,
          `Fare paid: ${francs(price)}. ${profile.timed && left <= 0 ? 'Tip deadline missed.' : 'Comfort too low for a tip.'}`));
    spawn();
    checkpoint();
  }

  function advanceContract(event: ContractEvent) {
    const { next, payment } = contractTransition(contract, event);
    if (next === contract) return;
    contract = next;
    if (payment) {
      earned += payment;
      rides++;
      say(merchant(), t(`Reçu remis. Tournée réglée : ${francs(payment)}${payment < CONTRACT_PRICE ? ', commission déduite' : ''}.`,
        `Receipt handed over. Tour paid: ${francs(payment)}${payment < CONTRACT_PRICE ? ', after commission' : ''}.`), 7);
      spawn();
    }
    checkpoint();
  }

  function offerContract(client: Client) {
    const decline = () => {
      talk = null;
      remove(client);
      advanceContract('decline');
      spawn();
      say(merchant(), t('Je vais m’arranger. Bonne journée !', 'I will sort it out. Have a good day!'));
    };
    open(merchant(), t(`Je dois retirer un colis, le livrer, puis revenir ici avec le reçu. ${francs(CONTRACT_PRICE)} au retour. Tu m’emmènes ?`,
      `I need to collect a parcel, deliver it, and come back here with the receipt. ${francs(CONTRACT_PRICE)} on return. Can you take me?`), [
      choice('Embarquer le commerçant', 'Take the shopkeeper', () => {
        talk = null;
        clearClients();
        advanceContract('accept');
        say(merchant(), t('Le bon de commande est dans le sac. En route pour le comptoir.', 'The order slip is in the bag. Let’s ride to the counter.'));
      }),
      choice('Décliner la tournée', 'Decline the tour', decline),
    ], decline, () => offerContract(client));
  }

  function disruption() {
    open(merchant(), t(`Le comptoir est fermé pour l’inventaire. On peut attendre ${WAIT_SECONDS} s sur place ou rouler au dépôt de secours. Il prendra ${francs(COMMISSION)} sur la tournée.`,
      `The counter is closed for stocktaking. We can wait here ${WAIT_SECONDS}s or ride to the backup depot. It will take ${francs(COMMISSION)} from the tour fee.`), [
      choice(`Attendre à l’arrêt · ${francs(CONTRACT_PRICE)} au retour`, `Wait here · ${francs(CONTRACT_PRICE)} on return`, () => {
        talk = null; wait = 0; advanceContract('wait'); events.onDialogue(null);
      }),
      choice(`Passer par le dépôt · ${francs(CONTRACT_PRICE - COMMISSION)} au retour`, `Ride to the depot · ${francs(CONTRACT_PRICE - COMMISSION)} on return`, () => {
        talk = null; advanceContract('detour'); say(merchant(), t('Je garde la commande. Direction dépôt.', 'I have the order slip. Let’s head to the depot.'));
      }),
    ], undefined, disruption);
  }

  function finish() {
    if (end) return;
    talk = null;
    events.onDialogue(null);
    events.onGoal(null);
    end = settleDay(save, rides, earned, fuel, accidents.repairs);
    if (long) checkpoint();
    else {
      save = { day: save.day + 1, savings: end.savings };
      store(KEY, save);
    }
    events.onDayEnd(end);
  }

  function reset() {
    if (long && end) save = { day: end.day + 1, savings: end.savings };
    speed = time = earned = fuel = rides = jolt = wait = profileIndex = 0;
    accidents = freshAccidents();
    walk.collision.reset();
    end = ride = talk = null;
    contract = circuit ? 'available' : 'declined';
    routeTarget = null;
    field = guide = null;
    shownHud = shownGoal = '';
    clearClients();
    bike.position.set(START.x, walk.ground(START.x, START.z), START.z);
    spawn();
    const first = clients[0]?.spot;
    const look = (long && first && routes.toward(first.id).guide(START)) || first?.position || new THREE.Vector3();
    heading = Math.atan2(bike.position.x - look.x, bike.position.z - look.z);
    bike.rotation.y = heading;
    events.onDayEnd(null);
    say(long ? t('Service long', 'Long shift') : t('Jour ', 'Day ') + save.day, long
      ? circuit
        ? t('11 min avant la fermeture des offres. Le repère vert signale le commerçant.', '11 min until offers close. The green marker marks the shopkeeper.')
        : t('11 min avant la fermeture des offres.', '11 min until offers close.')
      : t(`Ce soir, versez ${francs(OWNER_DUE)} au propriétaire. Arrêtez-vous près d’un client pour le prendre.`,
        `Tonight you owe the bike’s owner ${francs(OWNER_DUE)}. Stop near a passenger to pick them up.`), 7);
    checkpoint();
    placeCamera(1);
  }

  function resume(state: TourSave) {
    ({ time, earned, fuel, rides, wait, contract, end } = state);
    accidents = readAccidents(state.accidents) ?? freshAccidents();
    heading = state.pose.heading;
    bike.position.set(state.pose.x, walk.ground(state.pose.x, state.pose.z), state.pose.z);
    bike.rotation.y = heading;
    if (state.ride) {
      const saved = state.ride;
      ride = { ...saved, to: spots[saved.stop], profile: profiles.find((p) => p.id === saved.profile)! };
    }
    placeCamera(1);
    if (end) { events.onDayEnd(end); return; }
    if (contract === 'decision') disruption();
    else if (!ride && !contractActive(contract)) spawn();
  }

  const forward = () => new THREE.Vector3(-Math.sin(heading), 0, -Math.cos(heading));
  const head = new THREE.Vector3(), eye = new THREE.Vector3(), target = new THREE.Vector3();
  function placeCamera(smooth: number) {
    const back = forward().negate();
    head.copy(bike.position).y += 1.5;
    let reach = 6.5;   // la caméra ne traverse pas les façades
    for (let d = 1; d <= 6.5; d += 0.5) {
      if (walk.blocked(head.x + back.x * d, head.z + back.z * d)) { reach = Math.max(1.5, d - 0.5); break; }
    }
    eye.copy(head).addScaledVector(back, reach);
    eye.y += 2.4 + (6.5 - reach) * 0.4;   // au-dessus des bâches des étals
    camera.position.lerp(eye, smooth);
    target.copy(head).addScaledVector(back, -3);
    camera.lookAt(target);
    camera.position.y += Math.sin(jolt * 40) * jolt * 0.12;
  }

  function hit(force: number, own: number) {
    if (talk) return false;
    const consequence = impactConsequence(accidents, force, own);
    if (consequence.kind === 'none') return false;
    accidents = consequence.state;
    const major = consequence.kind === 'major';
    jolt = Math.max(jolt, major ? .95 : .3);
    if (ride) ride.comfort = Math.max(0, ride.comfort - consequence.comfort);
    if (major) {
      speed = 0;
      const message = consequence.fee
        ? t(`Choc important. Arrêt de sécurité et réparation : ${francs(consequence.fee)}.`, `Heavy collision. Safety stop and repair: ${francs(consequence.fee)}.`)
        : t('Choc important. Arrêt de sécurité ; plafond de réparation atteint.', 'Heavy collision. Safety stop; repair cap reached.');
      say(t('Moto endommagée', 'Damaged bike'), message, 4);
    } else say(ride ? t('Client', 'Passenger') : t('Moto', 'Bike'), t('Doucement, ça ne passe pas.', 'Easy, there’s no room.'), 1.5);
    return major;
  }

  /** Secousse d'un nid-de-poule : plus on arrive vite, plus le client souffre et plus la moto ralentit. */
  function bump(force: number) {
    jolt = Math.max(jolt, force);
    if (ride) {
      ride.comfort = Math.max(0, ride.comfort - 18 * force);
      say(t('Client', 'Passenger'), pick([
        t('Aïe, mon dos ! Regarde les trous !', 'Ouch, my back! Watch the potholes!'),
        t('Doucement ! Ma colonne !', 'Easy! My spine!'),
        t('Tu comptes les trous ou tu les vises ?', 'Are you counting the potholes or aiming for them?'),
      ]), 2.5);
    } else if (contractActive(contract)) say(merchant(), t('Doucement avec le colis !', 'Easy with the parcel!'), 2);
    else say(t('Moto', 'Bike'), t('Nid-de-poule !', 'Pothole!'), 1.5);
    speed *= 1 - 0.3 * force;
  }

  const down = (...codes: string[]) => (codes.some((c) => keys.has(c)) ? 1 : 0);

  function drive(dt: number) {
    const push = Math.hypot(stick.x, stick.y) > 0.2 ? stick : { x: 0, y: 0 };
    const gas = THREE.MathUtils.clamp(down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown') - push.y, -1, 1);
    const steer = THREE.MathUtils.clamp(down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft') + push.x, -1, 1);
    const brake = !!down('Space') || braking;
    accidents = tickAccidents(accidents, dt, gas);
    const motion = talk || immobilized(accidents) ? { speed: 0, distance: 0 } : driveSpeed(speed, gas, brake, dt);
    speed = motion.speed;
    const pace = dt > 0 ? motion.distance / dt : 0;
    // on tourne d'autant mieux qu'on roule, un peu moins vite à pleine vitesse
    const turn = -steer * THREE.MathUtils.clamp(pace / 3, -1, 1) * (2.2 - Math.abs(pace) * 0.08) * dt;
    const step = { x: -Math.sin(heading + turn / 2) * motion.distance, z: -Math.cos(heading + turn / 2) * motion.distance };
    heading += turn;
    const p = bike.position;
    const result = walk.collision.move(p, step, { radius: BIKE_RADIUS, offsets: BIKE_OFFSETS, yaw: heading }, dt, driven);
    let major = false;
    if (result.impact && !result.recovered && dt > 0) {
      major = hit(result.impact / dt, Math.abs(pace));
      speed *= Math.min(1, result.travel / Math.max(.001, Math.abs(motion.distance)));
    }
    if (result.recovered) speed = 0;
    bike.rotation.y = heading;
    bike.rotation.z = -steer * speed / BIKE_MAX * 0.25;
    p.x = result.position.x;
    p.z = result.position.z;
    fuel += result.travel * FUEL;
    for (let i = 1; i < driven.length && result.travel > 0; i++) {
      const hole = potholes.crossing(driven[i - 1], driven[i]);
      if (hole) {
        const force = roughness(result.travel / dt, hole.radius);
        if (force > 0) bump(force);
      }
    }
    p.y = walk.ground(p.x, p.z);
    if (major) checkpoint();
    if (ride && p.y > 0 && Math.abs(speed) > 4) ride.comfort = Math.max(0, ride.comfort - 4 * dt);
  }

  function contractStop() {
    if (!circuit) return null;
    switch (contract) {
      case 'supplier':
      case 'decision':
      case 'wait': return circuit.supplier;
      case 'backup': return circuit.backup;
      case 'delivery':
      case 'delivery-backup': return circuit.delivery;
      case 'return':
      case 'return-backup': return circuit.pickup;
      default: return null;
    }
  }

  function hud(dt: number) {
    const hour = Math.min(18, 6 + time / limit * 12);
    const minutes = String(Math.floor(hour % 1 * 6) * 10).padStart(2, '0');
    const clock = t(`${Math.floor(hour)} h ${minutes}`, `${Math.floor(hour)}:${minutes}`);
    const special = contractStop();
    const available = clients.find((c) => c.merchant);
    const to = special ?? ride?.to ?? available?.spot ?? clients.reduce<Spot | null>(
      (best, c) => (!best || c.spot.position.distanceTo(bike.position) < best.position.distanceTo(bike.position) ? c.spot : best), null);
    const where = to?.name || t('Carrefour', 'Junction');
    const stopDistance = to ? Math.hypot(to.stop.x - bike.position.x, to.stop.z - bike.position.z) : Infinity;
    const close = stopDistance < WAIT_AREA;
    let objective = ride ? t(`Déposez le client · ${where}`, `Drop off your passenger · ${where}`)
      : available ? t('Commerçant · tournée facultative', 'Shopkeeper · optional tour') : t('Arrêtez-vous près d’un client', 'Stop near a passenger');
    let cargo: string | undefined;
    if (special) {
      if (contract === 'supplier' || contract === 'decision' || contract === 'wait') {
        objective = contract === 'wait'
          ? t(`1/3 · Attendez à l’arrêt : ${Math.ceil(WAIT_SECONDS - wait)} s`, `1/3 · Wait at the stop: ${Math.ceil(WAIT_SECONDS - wait)} s`)
          : t(`1/3 · Comptoir · ${where}`, `1/3 · Counter · ${where}`);
        cargo = t('Commerçant à bord · bon de commande', 'Shopkeeper aboard · order slip');
      } else if (contract === 'backup') {
        objective = t(`1/3 · Dépôt de secours · ${where}`, `1/3 · Backup depot · ${where}`);
        cargo = t('Commerçant à bord · bon de commande · commission 150 F', 'Shopkeeper aboard · order slip · 150 F commission');
      } else if (contract.startsWith('delivery')) {
        objective = t(`2/3 · Livrez le colis · ${where}`, `2/3 · Deliver the parcel · ${where}`);
        cargo = t('Commerçant à bord · colis', 'Shopkeeper aboard · parcel');
      } else {
        objective = t(`3/3 · Retour au départ · ${where}`, `3/3 · Return to pickup · ${where}`);
        cargo = t('Commerçant à bord · reçu de livraison', 'Shopkeeper aboard · delivery receipt');
      }
    }
    const info = ride
      ? t(`Confort ${Math.round(ride.comfort)} % · ${ride.profile.timed
        ? ride.left > 0 ? `${Math.ceil(ride.left)} s pour le pourboire (≥ ${ride.profile.comfort} %)` : 'délai du pourboire dépassé'
        : 'pourboire à 90 %, sans délai'}`,
      `Comfort ${Math.round(ride.comfort)}% · ${ride.profile.timed
        ? ride.left > 0 ? `${Math.ceil(ride.left)}s to tip (≥ ${ride.profile.comfort}%)` : 'tip deadline missed'
        : 'tip at 90%, no time limit'}`)
      : time >= limit ? t('Offres fermées · terminez votre tournée', 'Offers closed · finish your tour')
        : t(`${clock} · versement du soir : ${francs(OWNER_DUE)}`, `${clock} · due tonight: ${francs(OWNER_DUE)}`);
    if (to !== routeTarget) {
      routeTarget = to;
      field = to && routes.toward(to.id);
      guideIn = 0;
      guide = null;
    }
    if (to && (guideIn -= dt) <= 0) {
      guide = field?.guide(bike.position) ?? null;
      guideIn = .2;
    }
    const hasGuide = !!guide && !!to;
    const direction = forward();
    const ahead = Math.min(20, Math.max(8, speed * 1.8));
    const hazard = speed >= 0 && !talk && potholes.crossing(bike.position, {
      x: bike.position.x + ahead * direction.x, z: bike.position.z + ahead * direction.z,
    });
    const nav = contract === 'wait' && close ? t('Restez à l’arrêt près du comptoir', 'Stay stopped by the counter')
      : stopDistance < CONTRACT_STOP ? t('Freinez dans la zone d’arrêt', 'Brake in the stopping area')
      : hazard ? t('Nid-de-poule devant · passez à 12 km/h ou évitez-le', 'Pothole ahead · slow to 12 km/h or steer around')
      : close ? t('Approchez au pas', 'Approach slowly')
      : hasGuide ? t('Suivez le repère sur la chaussée', 'Follow the marker on the road')
        : to ? t('Rejoignez une chaussée dégagée', 'Return to a clear street') : undefined;
    const incident = immobilized(accidents)
      ? accidents.paused > 0
        ? t(`Arrêt de sécurité · ${Math.ceil(accidents.paused)} s`, `Safety stop · ${Math.ceil(accidents.paused)} s`)
        : t('Relâchez l’accélérateur pour repartir', 'Release the throttle to move again')
      : accidents.repairs ? t(`Réparations du jour · ${francs(accidents.repairs)}`, `Today’s repairs · ${francs(accidents.repairs)}`) : undefined;
    const next = { money: earned, objective, info, cargo, nav, incident, speed: Math.round(Math.abs(speed) * 3.6) };
    const key = JSON.stringify(next);
    if (key !== shownHud) { shownHud = key; events.onHud(next); }

    let goal: { distance: number; angle: number } | null = null;
    const point = close ? to?.stop : guide;
    beacon.visible = !!to && !!point;
    if (to && point) {
      beacon.position.set(point.x, walk.ground(point.x, point.z) + 1.5, point.z);
      beacon.scale.y = close ? .16 : .085;
      const look = forward(), dx = point.x - bike.position.x, dz = point.z - bike.position.z;
      const angle = Math.atan2(look.x * dz - look.z * dx, look.x * dx + look.z * dz);
      goal = { distance: Math.round(long ? stopDistance : to.position.distanceTo(bike.position)), angle: Math.round(angle * 180 / Math.PI / 5) * 5 };
    }
    const goalKey = JSON.stringify(goal);
    if (goalKey !== shownGoal) { shownGoal = goalKey; events.onGoal(goal); }
  }

  function update(dt: number) {
    if (end) return;
    if (!talk) time += dt;
    if (noteLeft > 0 && (noteLeft -= dt) <= 0 && !talk) events.onDialogue(null);
    const idleAction = dayAction(time, limit, !!ride || contractActive(contract));
    if (idleAction === 'settle') { clearClients(); finish(); return; }
    for (const c of clients) {
      const p = c.spot.position;
      c.mixer.update(dt);
      c.sign.rotation.y += dt * 2;
      c.root.rotation.y = Math.atan2(p.x - bike.position.x, p.z - bike.position.z);
    }
    walk.collision.update(clients.map((client) => client.spot.position));
    drive(dt);
    jolt = Math.max(0, jolt - 2.5 * dt);
    solo.position.y = duo.position.y = Math.abs(Math.sin(jolt * 30)) * jolt * 0.18;
    const stopped = Math.abs(speed) < STOPPED && !immobilized(accidents);
    const special = contractStop();
    if (ride) {
      ride.left -= dt;
      if (ride.to.position.distanceTo(bike.position) < REACH + 1 && stopped) arrive();
    } else if (!talk && special) {
      const distance = Math.hypot(special.stop.x - bike.position.x, special.stop.z - bike.position.z);
      if (contract === 'wait' && distance < WAIT_AREA && Math.abs(speed) < .35) {
        wait = Math.min(WAIT_SECONDS, wait + dt);
        if (wait >= WAIT_SECONDS) {
          advanceContract('ready');
          say(merchant(), t('Le colis est chargé. Emmenons-le au client.', 'Parcel loaded. Let’s take it to the customer.'));
        }
      } else if (contract !== 'wait' && distance < CONTRACT_STOP && stopped) {
        const previous = contract;
        advanceContract('arrive');
        if (previous === 'supplier') disruption();
        if (previous === 'backup') say(merchant(), t('Colis chargé au dépôt. Le client nous attend.', 'Parcel collected at the depot. The customer is waiting.'));
        if (previous.startsWith('delivery')) say(merchant(), t('Colis remis. On rapporte le reçu au point de départ.', 'Parcel delivered. Let’s take the receipt back to pickup.'));
      }
    } else if (!talk && stopped) {
      const client = clients.find((c) => c.merchant
        ? Math.hypot(c.spot.stop.x - bike.position.x, c.spot.stop.z - bike.position.z) < CONTRACT_STOP
        : c.spot.position.distanceTo(bike.position) < REACH);
      if (client?.merchant) offerContract(client);
      else if (client) offer(client);
    }
    duo.visible = !!ride || contractActive(contract);
    solo.visible = !duo.visible;
    if (long && (checkpointIn -= dt) <= 0) checkpoint();
    hud(dt);
    placeCamera(1 - Math.exp(-8 * dt));
  }

  const choose = (index: number) => talk?.choices[index]?.go();
  addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (/^(Arrow|Space)/.test(e.code)) e.preventDefault();
    const digit = /^(Digit|Numpad)([1234])$/.exec(e.code);
    if (digit && !e.repeat) choose(Number(digit[2]) - 1);
    if (e.code === 'Escape' && !e.repeat) talk?.cancel?.();
  }, { signal });
  addEventListener('keyup', (e) => keys.delete(e.code), { signal });
  addEventListener('quete:frein', (e) => { braking = (e as CustomEvent<boolean>).detail; }, { signal });
  addEventListener('blur', () => { keys.clear(); braking = false; stick = { x: 0, y: 0 }; }, { signal });
  addEventListener('quete:manche', (e) => { stick = (e as CustomEvent<{ x: number; y: number }>).detail; }, { signal });
  addEventListener('quete:choix', (e) => choose((e as CustomEvent<number>).detail), { signal });
  addEventListener('quete:jour', () => { if (end) reset(); }, { signal });
  if (long) {
    addEventListener('pagehide', checkpoint, { signal });
    signal.addEventListener('abort', checkpoint);
  }
  addEventListener('quete:langue', () => talk?.refresh?.(), { signal });

  const ambience = new Audio('/assets/audio/sfx/sfx_traffic_01.mp3');
  ambience.loop = true;
  ambience.volume = 0.25;
  const unlock = () => ambience.play().catch(() => {});
  unlock();
  addEventListener('pointerdown', unlock, { once: true, signal });
  addEventListener('keydown', unlock, { once: true, signal });
  signal.addEventListener('abort', () => ambience.pause());

  if (resumed) resume(resumed);
  else reset();
  duo.visible = !!ride || contractActive(contract);
  solo.visible = !duo.visible;
  return { object, update, position: bike.position };
}
