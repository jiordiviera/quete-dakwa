// Personnes à aborder : marqueur, « E : parler », sous-titres et voix.
import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import type { Blocked } from './crowd';
import { SUBTITLES, getLang, role, t, watchLang } from './lang';
import { CLIENT, RIDER, SELLER, WATER, LOADER, type createMission, type Line } from './mission';
import type { createWalk } from './walk';

export type Dialogue = { speaker: string; text: string; hint: string; choices?: string[] };
type Sound = { id: string; file: string; text?: string };

const ROOT = '/assets/audio/';
const RANGE = 2.6;   // m, distance pour parler
const LEAVE = 4.5;   // m, on s'éloigne : la conversation s'arrête

// Rôles et emplacements ARTISTIC : personnages de fiction, aucun commerce réel.
// model : indice dans game/assets/characters ; at : point visé, ajusté au sol libre.
const PEOPLE = [
  { role: 'Vendeuse de fruits', model: 0, at: [82.5, -122.0], lines: ['dlg_vend_01', 'dlg_vend_03'] },
  { role: SELLER, model: 5, at: [90.0, -127.0], lines: ['dlg_vend_02', 'dlg_vend_05'] },
  { role: WATER, model: 2, at: [72.0, -112.0], lines: ['dlg_vend_04'] },
  { role: 'Taximan', model: 1, at: [86.0, -116.0], lines: ['dlg_taxi_01', 'dlg_taxi_05', 'dlg_taxi_04'] },
  { role: LOADER, model: 3, at: [66.0, -104.0], lines: ['dlg_taxi_03', 'dlg_taxi_02'] },
  { role: CLIENT, model: 1, at: [20.0, -70.0], lines: [] as string[] },
  // le benskineur est assis sur sa moto (modèle du quartier), pas un personnage debout
  { role: RIDER, model: -1, at: [84.0, -120.0], lines: [] as string[] },
];

type Person = (typeof PEOPLE)[number] & {
  root: THREE.Object3D; mixer: THREE.AnimationMixer | null; sign: THREE.Mesh; position: THREE.Vector3; next: number;
};

/** Premier point libre autour de la cible. */
function settle([x, z]: number[], blocked: Blocked, taken: THREE.Vector3[]) {
  for (let r = 0; r < 16; r += 0.4) {
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      if (!blocked(px, pz) && taken.every((t) => Math.hypot(t.x - px, t.z - pz) > 2)) return new THREE.Vector3(px, 0, pz);
    }
  }
  return new THREE.Vector3(x, 0, z);
}

export async function createInteractions(
  characters: GLTF[], walk: Awaited<ReturnType<typeof createWalk>>,
  onDialogue: (dialogue: Dialogue | null) => void, signal: AbortSignal,
  mission: ReturnType<typeof createMission>, moto: THREE.Object3D | undefined,
  roleModels: Record<string, GLTF | null> = {},
) {
  const catalogue = await (await fetch(ROOT + 'scripts/catalogue.json', { signal })).json();
  const sounds = new Map(([...catalogue.dialogue, ...catalogue.sfx] as Sound[]).map((s) => [s.id, s]));
  const object = new THREE.Group();
  const marker = new THREE.OctahedronGeometry(0.13);
  const markerMaterial = new THREE.MeshBasicMaterial({ color: '#E8B92E' });

  const taken: THREE.Vector3[] = [];
  const people = PEOPLE.map((spec, i) => {
    // le client attend sur un trottoir, pas sur la chaussée
    const position = settle(spec.at, spec.role === CLIENT ? (x, z) => walk.blocked(x, z) || !walk.ground(x, z) : walk.blocked, taken);
    taken.push(position);
    position.y = walk.ground(position.x, position.z);
    let root: THREE.Object3D, mixer: THREE.AnimationMixer | null = null;
    if (spec.model < 0) {
      root = moto ? moto.clone() : new THREE.Group();
      root.userData = {};
    } else {
      const gltf = roleModels[spec.role] ?? characters[spec.model % characters.length];
      root = cloneSkeleton(gltf.scene);
      mixer = new THREE.AnimationMixer(root);
      const idle = mixer.clipAction(gltf.animations.find((c) => c.name === 'idle')!);
      idle.time = i * 0.4;
      idle.play();
    }
    root.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.frustumCulled = false; });
    root.position.copy(position);
    const sign = new THREE.Mesh(marker, markerMaterial);
    sign.position.copy(position).y += 2.15;
    object.add(root, sign);
    return { ...spec, root, mixer, sign, position, next: 0 };
  });

  // colonne de lumière : la personne à rejoindre se voit de loin
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 30, 10, 1, true),
    new THREE.MeshBasicMaterial({ color: '#E8B92E', transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }));
  object.add(beacon);
  let current: Line | null = null;

  const voice = new Audio();
  const ambience = new Audio(ROOT + sounds.get('sfx_traffic_01')!.file.replace('audio/', ''));
  ambience.loop = true;
  ambience.volume = 0.25;
  let talking: Person | null = null, near: Person | null = null, time = 0, shown = '';

  function show(person: Person | null, line = '', hint = t('E : parler', 'E: talk'), choices?: string[]) {
    const key = person ? `${person.role}|${line}` : '';
    if (key === shown) return;   // l'interface React ne se met à jour qu'au changement
    shown = key;
    onDialogue(person && { speaker: role(person.role), text: line, hint, choices });
  }

  function close() {
    talking = null;
    current = null;
    voice.pause();
    show(null);
  }

  function say(person: Person, line: Line) {
    talking = person;
    current = line;
    voice.pause();
    const sound = sounds.get(line.voice);
    if (sound) {
      voice.src = ROOT + sound.file.replace('audio/', '');
      voice.play().catch(() => {});
    }
    show(person, line.text, line.choices ? t(`Choisissez (1–${line.choices.length} ou clic)`, `Choose (1–${line.choices.length} or click)`) : t('E : au revoir', 'E: goodbye'), line.choices?.map((c) => c.label));
  }

  function choose(index: number) {
    const choice = current?.choices?.[index];
    if (!choice || !talking) return;
    const person = talking, next = choice.go();
    if (next) say(person, next);
    else close();
  }

  function talk() {
    if (!walk.active) return;
    const person = talking || near;
    if (!person) return;
    if (current) { if (!current.choices) close(); return; }
    if (!talking) {
      const line = mission.line(person.role);
      if (line) { say(person, line); return; }
    }
    if (talking && person.next >= person.lines.length) { person.next = 0; close(); return; }
    talking = person;
    const sound = sounds.get(person.lines[person.next++]);
    if (!sound) {
      person.next = 0;
      say(person, { voice:'', text:t('Bonne journée !', 'Have a nice day!') });
      return;
    }
    voice.src = ROOT + sound.file.replace('audio/', '');
    voice.play().catch(() => {});   // le texte reste lisible si le son est refusé
    show(person, getLang() === 'en' ? SUBTITLES[sound.id] ?? sound.text : sound.text,
      person.next < person.lines.length ? t('E : continuer', 'E: continue') : t('E : au revoir', 'E: goodbye'));
  }

  // les navigateurs n'autorisent le son qu'après un geste
  const unlock = () => ambience.play().catch(() => {});
  addEventListener('pointerdown', unlock, { once: true, signal });
  addEventListener('keydown', (e) => {
    unlock();
    if (e.code === 'KeyE' && !e.repeat) talk();
    if (e.code === 'Escape') close();
    if (e.code === 'Digit1' || e.code === 'Numpad1') choose(0);
    if (e.code === 'Digit2' || e.code === 'Numpad2') choose(1);
    if (e.code === 'Digit3' || e.code === 'Numpad3') choose(2);
  }, { signal });
  addEventListener('quete:parler', talk, { signal });
  addEventListener('quete:choix', (e) => choose((e as CustomEvent<number>).detail), { signal });
  // changement de langue : on referme, la conversation se relit dans la bonne langue
  signal.addEventListener('abort', watchLang(() => { close(); shown = '?'; }));
  signal.addEventListener('abort', () => { voice.pause(); ambience.pause(); });

  const lastPlayer = walk.player.position.clone();
  function update(dt: number) {
    time += dt;
    const player = walk.player.position;
    const moved = Math.hypot(player.x-lastPlayer.x, player.z-lastPlayer.z);
    // La marche réelle est à 1,5 m/s, la course à 4,5 m/s.
    // Les téléportations et les grands sauts ne comptent pas.
    if (walk.active && dt > 0 && moved <= 4.6*dt + 0.001) mission.moved(moved, moved/dt > 1.8);
    lastPlayer.copy(player);
    let best: Person | null = null, bestDistance = RANGE;
    for (const person of people) {
      person.mixer?.update(dt);
      person.sign.rotation.y = time * 1.5;
      const dx = player.x - person.position.x, dz = player.z - person.position.z, d = Math.hypot(dx, dz);
      if (d < 8 && person.mixer) {  // on se tourne vers le joueur
        const turn = Math.atan2(-dx, -dz) - person.root.rotation.y;
        person.root.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 4);
      }
      if (d < bestDistance) { best = person; bestDistance = d; }
    }
    near = best as Person | null;
    const goal = people.find((p) => p.role === mission.target());
    beacon.visible = !!goal && player.distanceTo(goal.position) > 6;
    if (goal) beacon.position.copy(goal.position).y += 17;
    if (talking) {
      if (!walk.active || talking.position.distanceTo(player) > LEAVE) { talking.next = 0; close(); }
    } else if (near && walk.active) show(near);
    else show(null);
  }

  const where = (role: string | null) => people.find((p) => p.role === role)?.position;
  return { object, update, talk, people, where, close };
}
