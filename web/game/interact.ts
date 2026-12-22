// Personnes à aborder : marqueur, « E : parler », sous-titres et voix.
import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import type { Blocked } from './crowd';
import type { createWalk } from './walk';

export type Dialogue = { speaker: string; text: string; hint: string };
type Sound = { id: string; file: string; text?: string };

const ROOT = '/assets/audio/';
const RANGE = 2.6;   // m, distance pour parler
const LEAVE = 4.5;   // m, on s'éloigne : la conversation s'arrête

// Rôles et emplacements ARTISTIC : personnages de fiction, aucun commerce réel.
// model : indice dans game/assets/characters ; at : point visé, ajusté au sol libre.
const PEOPLE = [
  { role: 'Vendeuse de fruits', model: 0, at: [82.5, -122.0], lines: ['dlg_vend_01', 'dlg_vend_03'] },
  { role: 'Vendeuse de plantain', model: 5, at: [90.0, -127.0], lines: ['dlg_vend_02', 'dlg_vend_05'] },
  { role: "Vendeuse d'eau", model: 2, at: [72.0, -112.0], lines: ['dlg_vend_04'] },
  { role: 'Taximan', model: 1, at: [86.0, -116.0], lines: ['dlg_taxi_01', 'dlg_taxi_05', 'dlg_taxi_04'] },
  { role: 'Chargeur', model: 3, at: [66.0, -104.0], lines: ['dlg_taxi_03', 'dlg_taxi_02'] },
];

type Person = (typeof PEOPLE)[number] & {
  root: THREE.Object3D; mixer: THREE.AnimationMixer; sign: THREE.Mesh; position: THREE.Vector3; next: number;
};

/** Premier point libre autour de la cible. */
function settle([x, z]: number[], blocked: Blocked, taken: THREE.Vector3[]) {
  for (let r = 0; r < 8; r += 0.4) {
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
) {
  const catalogue = await (await fetch(ROOT + 'scripts/catalogue.json', { signal })).json();
  const sounds = new Map(([...catalogue.dialogue, ...catalogue.sfx] as Sound[]).map((s) => [s.id, s]));
  const object = new THREE.Group();
  const marker = new THREE.OctahedronGeometry(0.13);
  const markerMaterial = new THREE.MeshBasicMaterial({ color: '#E8B92E' });

  const taken: THREE.Vector3[] = [];
  const people = PEOPLE.map((spec, i) => {
    const gltf = characters[spec.model % characters.length];
    const root = cloneSkeleton(gltf.scene);
    root.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.frustumCulled = false; });
    const position = settle(spec.at, walk.blocked, taken);
    taken.push(position);
    position.y = walk.ground(position.x, position.z);
    root.position.copy(position);
    const mixer = new THREE.AnimationMixer(root);
    const idle = mixer.clipAction(gltf.animations.find((c) => c.name === 'idle')!);
    idle.time = i * 0.4;
    idle.play();
    const sign = new THREE.Mesh(marker, markerMaterial);
    sign.position.copy(position).y += 2.15;
    object.add(root, sign);
    return { ...spec, root, mixer, sign, position, next: 0 };
  });

  const voice = new Audio();
  const ambience = new Audio(ROOT + sounds.get('sfx_traffic_01')!.file.replace('audio/', ''));
  ambience.loop = true;
  ambience.volume = 0.25;
  let talking: Person | null = null, near: Person | null = null, time = 0, shown = '';

  function show(person: Person | null, line = '', more = false) {
    const key = person ? `${person.role}|${line}` : '';
    if (key === shown) return;   // l'interface React ne se met à jour qu'au changement
    shown = key;
    onDialogue(person && { speaker: person.role, text: line, hint: line ? (more ? 'E : continuer' : 'E : au revoir') : 'E : parler' });
  }

  function close() {
    talking = null;
    voice.pause();
    show(null);
  }

  function talk() {
    if (!walk.active) return;
    const person = talking || near;
    if (!person) return;
    if (talking && person.next >= person.lines.length) { person.next = 0; close(); return; }
    talking = person;
    const sound = sounds.get(person.lines[person.next++])!;
    voice.src = ROOT + sound.file.replace('audio/', '');
    voice.play().catch(() => {});   // le texte reste lisible si le son est refusé
    show(person, sound.text, person.next < person.lines.length);
  }

  // les navigateurs n'autorisent le son qu'après un geste
  const unlock = () => ambience.play().catch(() => {});
  addEventListener('pointerdown', unlock, { once: true, signal });
  addEventListener('keydown', (e) => {
    unlock();
    if (e.code === 'KeyE' && !e.repeat) talk();
    if (e.code === 'Escape') close();
  }, { signal });
  signal.addEventListener('abort', () => { voice.pause(); ambience.pause(); });

  function update(dt: number) {
    time += dt;
    const player = walk.player.position;
    let best: Person | null = null, bestDistance = RANGE;
    for (const person of people) {
      person.mixer.update(dt);
      person.sign.rotation.y = time * 1.5;
      const dx = player.x - person.position.x, dz = player.z - person.position.z, d = Math.hypot(dx, dz);
      if (d < 8) {  // on se tourne vers le joueur
        const turn = Math.atan2(-dx, -dz) - person.root.rotation.y;
        person.root.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 4);
      }
      if (d < bestDistance) { best = person; bestDistance = d; }
    }
    near = best as Person | null;
    if (talking) {
      if (!walk.active || talking.position.distanceTo(player) > LEAVE) { talking.next = 0; close(); }
    } else if (near && walk.active) show(near);
    else show(null);
  }

  return { object, update, talk, people };
}
