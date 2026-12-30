// Une journée de benskineur : conduire, prendre des clients, négocier, verser le soir.
// Personnages, prix et dialogues ARTISTIC (fiction). Destinations : lieux nommés d'OpenStreetMap (VERIFIED).
import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import type { Dialogue } from './interact';
import { num, t } from './lang.ts';
import type { Hud } from './mission';
import { createPotholes, type Pothole } from './potholes.ts';
import { BIKE_MAX, driveSpeed } from './movement.ts';
import type { createWalk } from './walk';

export type DayEnd = { day: number; rides: number; earned: number; fuel: number; owed: number; left: number; savings: number };
type District = {
  roads: { name: string | null; width: number; coords: [number, number][] }[];
  pois: { name: string | null; x: number; y: number }[];
};
type Events = {
  onDialogue: (dialogue: Dialogue | null) => void;
  onHud: (hud: Hud) => void;
  onGoal: (goal: { distance: number; angle: number } | null) => void;
  onDayEnd: (end: DayEnd | null) => void;
};
type Spot = { position: THREE.Vector3; name: string };
type Client = { root: THREE.Object3D; mixer: THREE.AnimationMixer; sign: THREE.Object3D; position: THREE.Vector3 };

const KEY = 'quete-dakwa:benskin';
const DAY = 360;          // s réelles : de 6 h à 18 h
const OWED = 2000;        // F CFA versés chaque soir au propriétaire de la moto
const FUEL = 0.25;        // F CFA d'essence par mètre
const BIKE_RADIUS = .43;
const BIKE_OFFSETS = [-.61, 0, .61];
const REACH = 4, STOPPED = 1.2;
const SLOW = 3.5;        // m/s : en dessous, un nid-de-poule passe sans secousse
const START = { x: 80, z: -118.5 };

const francs = (n: number) => `${num(n)} F`;
const round = (n: number) => Math.round(n / 50) * 50;
const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];

function load(): { day: number; savings: number } {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return data && [data.day, data.savings].every(Number.isFinite) ? data : { day: 1, savings: 0 };
  } catch {
    return { day: 1, savings: 0 };
  }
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
          spots.push({ position: new THREE.Vector3(x, walk.ground(x, z), z), name: road.name ?? '' });
        }
      }
    }
  }
  return spots;
}

export function createShift(
  characters: GLTF[], moto: THREE.Object3D, loaded: THREE.Object3D, district: District, walk: Awaited<ReturnType<typeof createWalk>>,
  camera: THREE.PerspectiveCamera, events: Events, signal: AbortSignal,
) {
  const spots = roadside(district, walk);
  // destinations : le bord de rue le plus proche d'un lieu nommé
  const places: Spot[] = district.pois.filter((p) => p.name).flatMap((p) => {
    const at = new THREE.Vector3(p.x, 0, -p.y);
    const near = spots.reduce<Spot | undefined>((a, b) => (!a || b.position.distanceTo(at) < a.position.distanceTo(at) ? b : a), undefined);
    return near && near.position.distanceTo(at) < 30 ? [{ position: near.position, name: p.name! }] : [];
  });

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
  const potholes = createPotholes(district.roads, walk, START);
  object.add(potholes.object);
  let inHole: Pothole | undefined, jolt = 0;

  const marker = new THREE.OctahedronGeometry(0.22);
  const yellow = new THREE.MeshBasicMaterial({ color: '#E8B92E' });
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 30, 10, 1, true),
    new THREE.MeshBasicMaterial({ color: '#E8B92E', transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }));
  object.add(beacon);

  let save = load();
  let clients: Client[] = [];
  let speed = 0, heading = 0, time = 0, earned = 0, fuel = 0, rides = 0, crashed = 0, over = false;
  let ride: { to: Spot; price: number; comfort: number; left: number } | null = null;
  let talk: { client: Client; choices: { label: string; go: () => void }[] } | null = null;
  let note = '', noteLeft = 0, shownHud = '', shownGoal = '';
  const keys = new Set<string>();
  let braking = false;   // bouton « Freiner » tenu au doigt
  let stick = { x: 0, y: 0 };

  const say = (speaker: string, text: string, seconds = 4) => {
    events.onDialogue({ speaker, text, hint: '' });
    note = speaker;
    noteLeft = seconds;
  };

  function spawn() {
    while (clients.length < 3) {
      const free = spots.filter((s) => s.position.distanceTo(bike.position) > 25 && clients.every((c) => c.position.distanceTo(s.position) > 40));
      // le premier client attend tout près : la journée démarre vite
      const near = free.filter((s) => s.position.distanceTo(bike.position) < 70);
      const spot = pick(!clients.length && near.length ? near : free);
      if (!spot) return;
      const gltf = pick(characters);
      const root = cloneSkeleton(gltf.scene);
      root.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.frustumCulled = false; });
      root.position.copy(spot.position);
      const mixer = new THREE.AnimationMixer(root);
      const idle = mixer.clipAction(gltf.animations.find((c) => c.name === 'idle')!);
      idle.time = Math.random() * 2;
      idle.play();
      const sign = new THREE.Mesh(marker, yellow);
      sign.position.copy(spot.position).y += 2.4;
      object.add(root, sign);
      clients.push({ root, mixer, sign, position: spot.position });
    }
  }

  function remove(client: Client) {
    object.remove(client.root, client.sign);
    clients = clients.filter((c) => c !== client);
  }

  function offer(client: Client) {
    const to = pick(places.filter((p) => { const d = p.position.distanceTo(client.position); return d > 60 && d < 300; })) ?? pick(spots);
    const distance = to.position.distanceTo(client.position);
    const fair = round(100 + distance * 1.2);
    const first = Math.max(100, round(fair * 0.85));
    const most = round(fair * (1 + Math.random() * 0.35));   // ce que la personne accepte au plus, caché

    const take = (price: number) => () => {
      ride = { to, price, comfort: 100, left: Math.round(distance / 4.5) + 12 };
      clients.slice().forEach(remove);
      talk = null;
      say(t('Client', 'Passenger'), t(`On y va pour ${francs(price)}. Doucement dans les trous !`, `Deal, ${francs(price)}. Go easy on the potholes!`));
    };
    const leave = (text: string) => () => { talk = null; remove(client); spawn(); say(t('Client', 'Passenger'), text); };
    const ask = (price: number) => () => {
      if (price <= most) take(price)();
      else if (price > most + 100) leave(t('Tu veux me ruiner ? Je prends un autre.', 'Are you trying to ruin me? I will take another one.'))();
      else open(t(`C'est trop. ${francs(most)}, pas plus.`, `Too much. ${francs(most)}, no more.`), [
        { label: t(`D'accord, ${francs(most)}`, `OK, ${francs(most)}`), go: take(most) },
        { label: t('Non, je passe', 'No, I will pass'), go: leave(t('Bonne journée alors.', 'Have a good day then.')) },
      ]);
    };
    function open(text: string, choices: { label: string; go: () => void }[]) {
      talk = { client, choices };
      noteLeft = 0;
      events.onDialogue({ speaker: t('Client', 'Passenger'), text, hint: t('Choisissez (1, 2, 3 ou clic)', 'Choose (1, 2, 3 or click)'), choices: choices.map((c) => c.label) });
    }
    const where = to.name || t('un carrefour', 'a junction'), metres = Math.round(distance / 10) * 10;
    open(t(`${where}, environ ${metres} m. Je te donne ${francs(first)}.`, `${where}, about ${metres} m. I will give you ${francs(first)}.`), [
      { label: t(`Ça marche : ${francs(first)}`, `Deal: ${francs(first)}`), go: take(first) },
      { label: t(`Plutôt ${francs(first + 100)}`, `How about ${francs(first + 100)}`), go: ask(first + 100) },
      { label: t(`Plutôt ${francs(first + 200)}`, `How about ${francs(first + 200)}`), go: ask(first + 200) },
    ]);
  }

  function arrive() {
    const { price, comfort, left } = ride!;
    const tip = comfort >= 80 && left > 0 ? 100 : 0;
    const cut = comfort < 40 ? 100 : 0;
    earned += price + tip - cut;
    rides++;
    ride = null;
    say(t('Client', 'Passenger'), cut ? t(`Tu as failli me tuer ! Je retire ${francs(cut)}.`, `You nearly killed me! I am keeping ${francs(cut)}.`)
      : tip ? t(`Rapide et propre. Tiens, ${francs(tip)} en plus.`, `Fast and smooth. Here, ${francs(tip)} extra.`) : t(`Merci. Voilà tes ${francs(price)}.`, `Thanks. Here is your ${francs(price)}.`));
    spawn();
  }

  function finish() {
    over = true;
    talk = null;
    ride = null;
    events.onDialogue(null);
    events.onGoal(null);
    const petrol = Math.round(fuel);
    const left = earned - petrol - OWED;
    const end = { day: save.day, rides, earned, fuel: petrol, owed: OWED, left, savings: save.savings + left };
    save = { day: save.day + 1, savings: end.savings };
    try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* stockage refusé */ }
    events.onDayEnd(end);
  }

  function reset() {
    speed = time = earned = fuel = rides = jolt = crashed = 0;
    walk.collision.reset();
    inHole = undefined;
    over = false;
    ride = talk = null;
    shownHud = shownGoal = '';
    clients.slice().forEach(remove);
    bike.position.set(START.x, walk.ground(START.x, START.z), START.z);
    // tourné vers le premier client
    spawn();
    const look = clients[0]?.position ?? new THREE.Vector3();
    heading = Math.atan2(bike.position.x - look.x, bike.position.z - look.z);
    bike.rotation.y = heading;
    events.onDayEnd(null);
    say(t('Jour ', 'Day ') + save.day, t(`Ce soir, versez ${francs(OWED)} au propriétaire. Arrêtez-vous près d'un client pour le prendre.`, `Tonight you owe the bike's owner ${francs(OWED)}. Stop near a passenger to pick them up.`), 7);
    placeCamera(1);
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

  function hit(force: number) {
    if (crashed > 0 || force < 2.5 || talk) return;
    crashed = 1.5;
    jolt = Math.max(jolt, .3);
    const damage = Math.min(7, Math.round(force));
    if (ride) ride.comfort = Math.max(0, ride.comfort - damage);
    say(ride ? t('Client', 'Passenger') : t('Moto', 'Bike'), t('Doucement, ça ne passe pas.', 'Easy, there’s no room.'), 1.5);
  }

  /** Secousse d'un nid-de-poule : plus on arrive vite, plus le client souffre et plus la moto ralentit. */
  function bump(radius: number) {
    const force = Math.abs(speed) / BIKE_MAX;
    jolt = 0.25 + 0.75 * force * radius;
    if (ride) {
      ride.comfort = Math.max(0, ride.comfort - Math.round(4 + 14 * force * radius));
      say(t('Client', 'Passenger'), pick([
        t('Aïe, mon dos ! Regarde les trous !', 'Ouch, my back! Watch the potholes!'),
        t('Doucement ! Ma colonne !', 'Easy! My spine!'),
        t('Tu comptes les trous ou tu les vises ?', 'Are you counting the potholes or aiming for them?'),
      ]), 2.5);
    }
    speed *= 1 - 0.3 * force;
  }

  const down = (...codes: string[]) => (codes.some((c) => keys.has(c)) ? 1 : 0);

  function drive(dt: number) {
    const push = Math.hypot(stick.x, stick.y) > 0.2 ? stick : { x: 0, y: 0 };
    const gas = THREE.MathUtils.clamp(down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown') - push.y, -1, 1);
    const steer = THREE.MathUtils.clamp(down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft') + push.x, -1, 1);
    const brake = !!down('Space') || braking;
    const motion = talk ? { speed: 0, distance: 0 } : driveSpeed(speed, gas, brake, dt);
    speed = motion.speed;
    const pace = dt > 0 ? motion.distance / dt : 0;
    // on tourne d'autant mieux qu'on roule, un peu moins vite à pleine vitesse
    const turn = -steer * THREE.MathUtils.clamp(pace / 3, -1, 1) * (2.2 - Math.abs(pace) * 0.08) * dt;
    const step = { x: -Math.sin(heading + turn / 2) * motion.distance, z: -Math.cos(heading + turn / 2) * motion.distance };
    heading += turn;
    const p = bike.position;
    const result = walk.collision.move(p, step, { radius: BIKE_RADIUS, offsets: BIKE_OFFSETS, yaw: heading }, dt);
    if (result.impact && !result.recovered && dt > 0) {
      hit(result.impact / dt);
      speed *= Math.min(1, result.travel / Math.max(.001, Math.abs(motion.distance)));
    }
    if (result.recovered) speed = 0;
    bike.rotation.y = heading;
    bike.rotation.z = -steer * speed / BIKE_MAX * 0.25;
    p.x = result.position.x;
    p.z = result.position.z;
    fuel += result.travel * FUEL;
    const hole = potholes.at(p.x, p.z);
    if (hole && hole !== inHole && Math.abs(speed) > SLOW) bump(hole.radius);
    inHole = hole;
    p.y = walk.ground(p.x, p.z);
    if (ride && p.y > 0 && Math.abs(speed) > 4) ride.comfort = Math.max(0, ride.comfort - 4 * dt);
  }

  function hud() {
    const hour = Math.min(18, 6 + time / DAY * 12);
    const minutes = String(Math.floor(hour % 1 * 6) * 10).padStart(2, '0');
    const clock = t(`${Math.floor(hour)} h ${minutes}`, `${Math.floor(hour)}:${minutes}`);
    const dest = ride ? ride.to.name || t('un carrefour', 'a junction') : '';
    const objective = ride ? t(`Déposez le client : ${dest}`, `Drop off your passenger: ${dest}`) : t('Arrêtez-vous près d’un client', 'Stop near a passenger');
    const info = ride
      ? t(`Confort ${Math.round(ride.comfort)} % · ${ride.left > 0 ? `${Math.ceil(ride.left)} s pour le pourboire` : 'en retard'}`,
        `Comfort ${Math.round(ride.comfort)}% · ${ride.left > 0 ? `${Math.ceil(ride.left)} s left for a tip` : 'late'}`)
      : t(`${clock} · versement du soir : ${francs(OWED)}`, `${clock} · due tonight: ${francs(OWED)}`);
    const next = { money: earned, objective, info };
    const key = JSON.stringify(next);
    if (key !== shownHud) { shownHud = key; events.onHud(next); }

    const to = ride?.to.position ?? clients.reduce<THREE.Vector3 | null>(
      (best, c) => (!best || c.position.distanceTo(bike.position) < best.distanceTo(bike.position) ? c.position : best), null);
    beacon.visible = !!to && to.distanceTo(bike.position) > 6;
    let goal: { distance: number; angle: number } | null = null;
    if (to) {
      beacon.position.copy(to).y += 17;
      const look = forward(), dx = to.x - bike.position.x, dz = to.z - bike.position.z;
      const angle = Math.atan2(look.x * dz - look.z * dx, look.x * dx + look.z * dz);
      goal = { distance: Math.round(Math.hypot(dx, dz)), angle: Math.round(angle * 180 / Math.PI / 5) * 5 };
    }
    const goalKey = JSON.stringify(goal);
    if (goalKey !== shownGoal) { shownGoal = goalKey; events.onGoal(goal); }
  }

  function update(dt: number) {
    for (const c of clients) {
      c.mixer.update(dt);
      c.sign.rotation.y += dt * 2;
      c.root.rotation.y = Math.atan2(c.position.x - bike.position.x, c.position.z - bike.position.z);
    }
    duo.visible = !!ride;
    solo.visible = !ride;
    if (over) return;
    time += dt;
    crashed -= dt;
    if (noteLeft > 0 && (noteLeft -= dt) <= 0 && note && !talk) events.onDialogue(null);
    walk.collision.update(clients.map((client) => client.position));
    drive(dt);
    jolt = Math.max(0, jolt - 2.5 * dt);
    solo.position.y = duo.position.y = Math.abs(Math.sin(jolt * 30)) * jolt * 0.18;
    if (ride) {
      ride.left -= dt;
      if (ride.to.position.distanceTo(bike.position) < REACH + 1 && Math.abs(speed) < STOPPED) arrive();
    } else if (talk) {
      // rien : la moto attend la réponse
    } else if (Math.abs(speed) < STOPPED) {
      const client = clients.find((c) => c.position.distanceTo(bike.position) < REACH);
      if (client) offer(client);
    }
    // la journée se termine après la course en cours
    if (time >= DAY && !ride && !talk) { finish(); return; }
    hud();
    placeCamera(1 - Math.exp(-8 * dt));
  }

  const choose = (index: number) => talk?.choices[index]?.go();
  addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (/^(Arrow|Space)/.test(e.code)) e.preventDefault();
    const digit = /^(Digit|Numpad)([123])$/.exec(e.code);
    if (digit && !e.repeat) choose(Number(digit[2]) - 1);
  }, { signal });
  addEventListener('keyup', (e) => keys.delete(e.code), { signal });
  addEventListener('quete:frein', (e) => { braking = (e as CustomEvent<boolean>).detail; }, { signal });
  addEventListener('blur', () => { keys.clear(); braking = false; stick = { x: 0, y: 0 }; }, { signal });
  addEventListener('quete:manche', (e) => { stick = (e as CustomEvent<{ x: number; y: number }>).detail; }, { signal });
  addEventListener('quete:choix', (e) => choose((e as CustomEvent<number>).detail), { signal });
  addEventListener('quete:jour', reset, { signal });

  const ambience = new Audio('/assets/audio/sfx/sfx_traffic_01.mp3');
  ambience.loop = true;
  ambience.volume = 0.25;
  const unlock = () => ambience.play().catch(() => {});
  unlock();
  addEventListener('pointerdown', unlock, { once: true, signal });
  addEventListener('keydown', unlock, { once: true, signal });
  signal.addEventListener('abort', () => ambience.pause());

  reset();
  return { object, update, position: bike.position };
}
