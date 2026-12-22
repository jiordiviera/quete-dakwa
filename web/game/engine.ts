// Scène Three.js du quartier : chargement, boucle de rendu, sauvegarde de la position.
import * as THREE from 'three';
import { createShift, type DayEnd } from './benskin';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createCrowd, loadCharacters } from './crowd';
import { createInteractions, type Dialogue } from './interact';
import { t, watchLang } from './lang';
import { pairSilhouettes } from './lod';
import { createMission, type Hud } from './mission';
import { optimize } from './optimize';
import { loadSave, writeSave } from './save';
import { createTraffic } from './traffic';
import { createWalk } from './walk';

export type GameEvents = {
  onProgress: (fraction: number, label: string) => void;
  onReady: () => void;
  onError: (message: string) => void;
  onDialogue: (dialogue: Dialogue | null) => void;
  onHud: (hud: Hud) => void;
  onGoal: (goal: { distance: number; angle: number } | null) => void;
  onRide: () => void;
  onDayEnd: (end: DayEnd | null) => void;
};

const START = { x: 80, z: -118.5, yaw: Math.PI * 0.75 };

/** Monte le jeu dans `container` et renvoie la fonction qui le démonte. */
export function createGame(container: HTMLElement, events: GameEvents, benskin = false) {
  const abort = new AbortController();
  const { signal } = abort;
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.setSize(container.clientWidth, container.clientHeight);
  container.appendChild(renderer.domElement);
  // ombres : pas sur les écrans tactiles (téléphones), la passe en plus y coûte trop. ?ombres=0 pour comparer.
  const shadows = new URLSearchParams(location.search).get('ombres') !== '0' && !window.matchMedia('(pointer: coarse)').matches;
  renderer.shadowMap.enabled = shadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // netteté sur les écrans à mise à l'échelle ; plafonnée pour les cartes graphiques intégrées
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, shadows ? 1.25 : 1.5));

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#b9c4cc');
  scene.fog = new THREE.Fog('#b9c4cc', 110, 620);   // brume : même teinte que le ciel
  scene.add(new THREE.HemisphereLight('#dfeaf5', '#9a7a5a', 2.3));
  const sun = new THREE.DirectionalLight('#fff1d8', 2.8);
  const sunOffset = new THREE.Vector3(80, 240, 60);
  sun.position.copy(sunOffset);
  sun.castShadow = shadows;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.4;
  Object.assign(sun.shadow.camera, { near: 1, far: 700 });
  scene.add(sun, sun.target);

  const camera = new THREE.PerspectiveCamera(50, container.clientWidth / container.clientHeight, 0.5, 2000);
  camera.position.set(150, 170, 220);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.update();

  window.addEventListener('resize', () => {
    camera.aspect = container.clientWidth / container.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(container.clientWidth, container.clientHeight);
  }, { signal });

  const draco = new DRACOLoader().setDecoderPath('/draco/');
  const loader = new GLTFLoader().setDRACOLoader(draco);

  async function start() {
    const [gltf, characters, silhouettes] = await Promise.all([
      // le quartier est le gros fichier : il fait avancer la barre jusqu'à 80 %
      loader.loadAsync('/assets/quartier.glb', (e) => events.onProgress(0.8 * Math.min(1, e.loaded / (e.total || 19.3e6)), t('Téléchargement du quartier', 'Downloading the district'))),
      loadCharacters(loader),
      loader.loadAsync('/assets/quartier_lod.glb'),
    ]);
    if (signal.aborted) return;
    events.onProgress(0.84, t('Installation des habitants', 'Moving in the residents'));
    await new Promise((resolve) => setTimeout(resolve, 60));   // laisse la barre s'afficher avant le calcul
    if (signal.aborted) return;
    gltf.scene.updateMatrixWorld(true);
    // sol et façades vus de biais : filtrage anisotrope, sinon les textures bavent au loin
    gltf.scene.traverse((o) => {
      for (const m of [(o as THREE.Mesh).material ?? []].flat()) {
        const map = (m as THREE.MeshStandardMaterial).map;
        if (map) map.anisotropy = 8;
      }
    });
    const pairs = pairSilhouettes(gltf, silhouettes);   // avant que la foule ne retire les passants
    const crowd = createCrowd(gltf.scene, characters);
    // modèles _00 et _03 : avec un passager (blender/generators/vehicles.py) ; _05, même rouge, est seul
    const bike = (variant: string) => gltf.scene.children.find((o) => o.name.startsWith(`VEH_mototaxi_${variant}`))?.clone();
    const moto = bike('05'), loaded = bike('00');
    const opt = await optimize(gltf.scene, pairs);
    const walk = await createWalk(crowd, camera, controls, renderer.domElement, loadSave() ?? START, signal);
    // journée de benskineur : ni mission ni marche, on conduit (walk ne sert que pour les collisions)
    let arrive = () => {};
    const mission = createMission(events.onHud, () => arrive());
    const talk = benskin ? null : await createInteractions(characters, walk, events.onDialogue, signal, mission, moto);
    arrive = () => {   // course en benskin : on descend à côté du client
      const client = talk?.where(mission.target());
      if (!client) return;
      events.onRide();
      const around = Array.from({ length: 16 }, (_, i) => {
        const a = i * Math.PI / 8;
        return { x: client.x + Math.cos(a) * 2.2, z: client.z + Math.sin(a) * 2.2 };
      }).filter((p) => !walk.blocked(p.x, p.z));
      const spot = around.find((p) => walk.ground(p.x, p.z)) ?? around[0];
      if (spot) walk.place(spot.x, spot.z, client);
    };
    if (talk) {
      mission.hud();
      signal.addEventListener('abort', watchLang(mission.hud));
    }
    let shownGoal = '';
    const look = new THREE.Vector3();
    const point = () => {   // distance et direction du but, par rapport à la caméra
      const to = talk?.where(mission.target()), from = walk.player.position;
      let goal: { distance: number; angle: number } | null = null;
      if (to) {
        camera.getWorldDirection(look);
        const dx = to.x - from.x, dz = to.z - from.z;
        const angle = Math.atan2(look.x * dz - look.z * dx, look.x * dx + look.z * dz);
        goal = { distance: Math.round(Math.hypot(dx, dz)), angle: Math.round(angle * 180 / Math.PI / 5) * 5 };
      }
      const key = JSON.stringify(goal);
      if (key !== shownGoal) { shownGoal = key; events.onGoal(goal); }
    };
    events.onProgress(0.94, t('Mise en route de la circulation', 'Starting the traffic'));
    const district = await (await fetch('/assets/akwa_local.json', { signal })).json();
    const horn = new Audio('/assets/audio/sfx/sfx_traffic_02.mp3');
    horn.volume = 0.5;
    const traffic = createTraffic(gltf.scene, district.roads, opt.refresh, () => { horn.currentTime = 0; horn.play().catch(() => {}); });
    signal.addEventListener('abort', () => horn.pause());
    if (signal.aborted) return;
    const shift = benskin && moto && loaded ? createShift(characters, moto, loaded, district, walk, camera, traffic, events, signal) : null;
    if (shift) {
      walk.setActive(false);
      controls.enabled = false;
      crowd.player(new THREE.Vector3(0, -100, 0), 0, 0, 0);   // pas de personnage à pied
    }
    scene.add(opt.object, crowd.object, talk?.object ?? shift!.object);
    // ?stats : images par seconde et triangles, pour mesurer
    const stats = new URLSearchParams(location.search).has('stats') ? { frames: 0, traffic: 0, since: performance.now() } : null;
    const noTraffic = new URLSearchParams(location.search).has('fige');

    const save = () => {
      if (benskin) return;
      const { x, z } = walk.player.position;
      writeSave({ x, z, yaw: walk.player.rotation.y });
    };
    const saving = window.setInterval(save, 3000);
    window.addEventListener('pagehide', save, { signal });
    signal.addEventListener('abort', () => { window.clearInterval(saving); save(); });

    if (shadows) {
      // les marqueurs et balises (matériau sans éclairage) ne projettent pas d'ombre
      scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh || (mesh.material as THREE.MeshBasicMaterial).isMeshBasicMaterial) return;
        mesh.receiveShadow = true;
        mesh.castShadow = mesh.userData.fixe === true;
      });
      renderer.shadowMap.autoUpdate = false;   // redessinée seulement quand elle doit changer
    }
    // la carte d'ombres suit le joueur ; plus large quand la caméra monte
    let half = 0, age = 30;
    const lightShadows = (focus: THREE.Vector3) => {
      const size = Math.min(320, Math.max(60, Math.ceil(camera.position.y * 1.4 / 20) * 20));
      if (size !== half) {
        half = size;
        Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half });
        sun.shadow.camera.updateProjectionMatrix();
      }
      const step = half / 8;   // la carte reste fixe tant que le joueur ne s'est pas assez éloigné
      const x = Math.round(focus.x / step) * step, z = Math.round(focus.z / step) * step;
      // de temps en temps aussi : la caméra a pu tourner et découvrir d'autres bâtiments
      if (x !== sun.target.position.x || z !== sun.target.position.z || ++age >= 30) {
        age = 0;
        sun.target.position.set(x, 0, z);
        sun.position.copy(sun.target.position).add(sunOffset);
        renderer.shadowMap.needsUpdate = true;
      }
    };

    // machine trop juste : moins de 45 img/s pendant 6 s, on coupe les ombres (?ombres=1 les force)
    const slow = { frames: 0, since: performance.now(), count: 0 };
    const forced = new URLSearchParams(location.search).get('ombres') === '1';
    const watchSpeed = () => {
      const ms = performance.now() - slow.since;
      slow.frames++;
      if (ms < 3000) return;
      // une fenêtre bien plus longue : l'onglet était en arrière-plan, on ne compte pas
      slow.count = ms < 4000 && slow.frames * 1000 / ms < 45 ? slow.count + 1 : 0;
      Object.assign(slow, { frames: 0, since: performance.now() });
      if (slow.count >= 2) sun.castShadow = false;
    };

    const clock = new THREE.Clock();
    renderer.setAnimationLoop(() => {
      const dt = Math.min(clock.getDelta(), 0.05);
      if (shift) {
        crowd.update(dt, camera);
        shift.update(dt);
      } else {
        walk.update(dt);
        talk!.update(dt);
        point();
      }
      const before = performance.now();
      if (!noTraffic) traffic.update(dt, shift?.position ?? walk.player.position);
      if (stats) stats.traffic += performance.now() - before;
      // marge : un bâtiment juste hors champ garde son ombre dans l'image
      opt.update(camera, shadows ? 40 : 0);
      if (sun.castShadow) {
        lightShadows(shift?.position ?? walk.player.position);
        if (!forced) watchSpeed();
      }
      renderer.render(scene, camera);
      if (stats && ++stats.frames && performance.now() - stats.since >= 1000) {
        const fps = Math.round(stats.frames * 1000 / (performance.now() - stats.since));
        document.title = `${fps} img/s · ${(renderer.info.render.triangles / 1e6).toFixed(2)} M · ${pairs.size} silhouettes · ${traffic.count} véhicules · circulation ${(stats.traffic / stats.frames).toFixed(1)} ms`;
        Object.assign(stats, { frames: 0, traffic: 0, since: performance.now() });
      }
    });
    events.onReady();
  }

  start().catch((error: unknown) => {
    if (!signal.aborted) events.onError(error instanceof Error ? error.message : String(error));
  });

  return () => {
    abort.abort();
    renderer.setAnimationLoop(null);
    controls.dispose();
    draco.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  };
}
