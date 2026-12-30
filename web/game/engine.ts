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
import { createMission, WATER, SELLER, type Hud } from './mission';
import { optimize } from './optimize';
import { loadSave, writeSave } from './save';
import { createTraffic } from './traffic';
import { morningSky, paintDistrict } from './streetArt';
import { decorObstacles, furnishMission } from './missionProps';
import { createWalk } from './walk';
import { loadHeroStreet, replaceHeroBuildings } from './heroStreet';
import { addDistrictFacades, applyStreetVehicles, loadStreetAppearance, streetAppearanceEnabled } from './streetAppearance';
import { renderProfile, reduceBudget, sceneProfile, viewRange, reduceSceneDetail, recoverSceneDetail, recoverBudget, isGameplaySample, type SceneDetail, type Quality, type RenderBudget } from './quality';
import { classifyStartupError, type StartupFailure } from './startup';

export type GameEvents = {
  onProgress: (fraction: number, label: string) => void;
  onReady: () => void;
  onError: (failure: StartupFailure) => void;
  onDialogue: (dialogue: Dialogue | null) => void;
  onHud: (hud: Hud) => void;
  onGoal: (goal: { distance: number; angle: number } | null) => void;
  onRide: () => void;
  onDayEnd: (end: DayEnd | null) => void;
};

const START = { x: 80, z: -118.5, yaw: Math.PI * 0.75 };

/** Monte le jeu dans `container` et renvoie la fonction qui le démonte. */
export function createGame(container: HTMLElement, events: GameEvents, benskin = false, quality: Quality = 'auto') {
  const abort = new AbortController();
  const { signal } = abort;
  const params = new URLSearchParams(location.search);
  const realistic = quality !== 'light' && params.get('look') !== 'original';
  const heroStreet = streetAppearanceEnabled(quality, params.get('look'));
  const touch = window.matchMedia('(pointer: coarse)').matches;
  const preferredDetail: SceneDetail = quality === 'light' ? 'light' : 'normal';
  let detail: SceneDetail = preferredDetail;
  const profile = renderProfile(quality, touch, window.devicePixelRatio, params.get('ombres'));
  const preferredBudget: RenderBudget = { shadows: profile.shadows, pixelRatio: profile.pixelRatio };
  let budget: RenderBudget = { ...preferredBudget };
  const renderer = new THREE.WebGLRenderer({ antialias: profile.antialias, powerPreference: quality === 'light' ? 'low-power' : 'default' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.setSize(container.clientWidth, container.clientHeight);
  container.appendChild(renderer.domElement);
  // ombres : pas sur les écrans tactiles (téléphones), la passe en plus y coûte trop. ?ombres=0 pour comparer.
  const shadows = profile.shadows;
  renderer.shadowMap.enabled = shadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // netteté sur les écrans à mise à l'échelle ; plafonnée pour les cartes graphiques intégrées
  renderer.setPixelRatio(profile.pixelRatio);
  renderer.domElement.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    renderer.setAnimationLoop(null);
    if (!signal.aborted) events.onError('context-lost');
  }, { signal });

  const scene = new THREE.Scene();
  const sky = morningSky(realistic);
  scene.background = sky;
  signal.addEventListener('abort', () => sky.dispose(), {once:true});
  // The actual Colab-baked equirectangular image replaces the flat gradient
  // in the prototype only; failure preserves the original lightweight sky.
  if (heroStreet) new THREE.TextureLoader().load('/art/coastal-sky.jpg', (texture) => {
    if (signal.aborted) { texture.dispose(); return; }
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.mapping = THREE.EquirectangularReflectionMapping;
    scene.background = texture;
    signal.addEventListener('abort', () => texture.dispose(), {once:true});
  }, undefined, () => { /* Keep gradient fallback. */ });

  const fog = new THREE.Fog(realistic ? '#c6d6d7' : '#ebcfa9', Math.min(165, profile.viewDistance * 0.4), profile.viewDistance);
  scene.fog = fog;   // brume : même teinte que le ciel
  scene.add(new THREE.HemisphereLight(realistic ? '#dcefff' : '#d9ebf5', realistic ? '#aa957c' : '#b6a08b', realistic ? 1.65 : 1.86));
  const sun = new THREE.DirectionalLight(realistic ? '#fff0d9' : '#ffead0', realistic ? 2.85 : 2.5);
  const sunOffset = new THREE.Vector3(144, 172, 100);
  sun.position.copy(sunOffset);
  sun.castShadow = shadows;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.4;
  Object.assign(sun.shadow.camera, { near: 1, far: 700 });
  scene.add(sun, sun.target);

  const camera = new THREE.PerspectiveCamera(50, container.clientWidth / container.clientHeight, 0.5, 2000);
  camera.position.set(150, 170, 220);
  const updateView = () => {
    const range = viewRange(profile.viewDistance, camera.position.y);
    if (fog.far === range && camera.far === range + 25) return;
    fog.near = Math.min(165, range * 0.4);
    fog.far = range;
    camera.far = range + 25;
    camera.updateProjectionMatrix();
  };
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
    const [gltf, characters, silhouettes, district, missionAssets, upgrade, appearance] = await Promise.all([
      // le quartier est le gros fichier : il fait avancer la barre jusqu'à 80 %
      loader.loadAsync('/assets/quartier.glb', (e) => { if (!signal.aborted) events.onProgress(0.8 * Math.min(1, e.loaded / (e.total || 19.3e6)), t('Téléchargement du quartier', 'Downloading the district')); }),
      loadCharacters(loader, '/assets/characters/', signal),
      loader.loadAsync('/assets/quartier_lod.glb'),
      // Un seul téléchargement et une seule lecture JSON pour la marche, le trafic et les missions.
      fetch('/assets/akwa_local.json', { signal }).then((response) => {
        if (!response.ok) throw new Error('Données du quartier indisponibles');
        return response.json();
      }),
      benskin ? Promise.resolve(null) : loader.loadAsync('/art/mission-props.glb').catch(() => null),
      loadHeroStreet(loader, heroStreet),
      loadStreetAppearance(loader, heroStreet, signal),
    ]);
    if (signal.aborted) return;
    events.onProgress(0.84, t('Installation des habitants', 'Moving in the residents'));
    await new Promise((resolve) => setTimeout(resolve, 60));   // laisse la barre s'afficher avant le calcul
    if (signal.aborted) return;
    const heroBuildingsLoaded = replaceHeroBuildings(gltf.scene, upgrade.street);
    gltf.scene.updateMatrixWorld(true);
    const groundHero = paintDistrict(gltf.scene, signal, realistic, heroBuildingsLoaded);
    const pairs = pairSilhouettes(gltf, silhouettes);
    // Mission furniture clearance uses the original fixed prop and vehicle envelopes.
    const missionObstacles = missionAssets ? decorObstacles(gltf.scene) : [];
    const facadeChunks = addDistrictFacades(gltf.scene, appearance.facades);
    const vehicles = applyStreetVehicles(gltf.scene, appearance.vehicles);
    // sol et façades vus de biais : filtrage anisotrope, sinon les textures bavent au loin
    gltf.scene.traverse((o) => {
      for (const m of [(o as THREE.Mesh).material ?? []].flat()) {
        const map = (m as THREE.MeshStandardMaterial).map;
        if (map) map.anisotropy = Math.min(profile.anisotropy, renderer.capabilities.getMaxAnisotropy());
      }
    });
    const crowd = createCrowd(gltf.scene, characters, profile, upgrade.player);
    // modèles _00 et _03 : avec un passager (blender/generators/vehicles.py) ; _05, même rouge, est seul
    const bike = (variant: string) => gltf.scene.children.find((o) => o.name.startsWith(`VEH_mototaxi_${variant}`))?.clone();
    const moto = bike('05'), loaded = bike('00');
    const opt = await optimize(gltf.scene, pairs, profile, vehicles.silhouettes);
    if (signal.aborted) return;
    const walk = await createWalk(crowd, camera, controls, renderer.domElement, loadSave() ?? START, signal, district);
    if (signal.aborted) return;
    if (!benskin) groundHero(walk.player.position);
    // journée de benskineur : ni mission ni marche, on conduit (walk ne sert que pour les collisions)
    let arrive = () => {};
    const mission = createMission(events.onHud, () => arrive());
    const talk = benskin ? null : await createInteractions(characters, walk, events.onDialogue, signal, mission, moto, { [WATER]: upgrade.water, [SELLER]: upgrade.plantain });
    if (signal.aborted) return;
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
      const furnished = furnishMission(missionAssets, talk.people, walk, district.roads, missionObstacles, signal);
      walk.addStreetObstacles(furnished.solid);
      talk.object.add(furnished.object);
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
    const horn = new Audio('/assets/audio/sfx/sfx_traffic_02.mp3');
    horn.volume = 0.5;
    const traffic = createTraffic(gltf.scene, district.roads, opt.refresh, () => { horn.currentTime = 0; horn.play().catch(() => {}); });
    signal.addEventListener('abort', () => horn.pause());
    if (signal.aborted) return;
    const shift = benskin && moto && loaded ? createShift(characters, moto, loaded, district, walk, camera, traffic, events, signal) : null;
    if (benskin && !shift) throw new Error('Modèle de moto indisponible');
    if (shift) {
      walk.setActive(false);
      controls.enabled = false;
      crowd.player(new THREE.Vector3(0, -100, 0), 0, 0, 0);   // pas de personnage à pied
    }
    scene.add(opt.object, crowd.object, talk?.object ?? shift!.object);
    // ?stats : images par seconde et triangles, pour mesurer
    const stats = new URLSearchParams(location.search).has('stats') ? { frames: 0, traffic: 0, update: 0, draw: 0, since: performance.now() } : null;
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

    // Une mesure en arrière-plan ne doit pas dégrader le jeu quand le joueur revient.
    // Deux fenêtres lentes pour baisser, trois rapides pour remonter, avec délai anti-oscillation.
    const slow = { frames: 0, since: performance.now(), count: 0, fast: 0 };
    let recoverAfter = 0;
    const forced = params.get('ombres') === '1' && shadows;
    const resetSpeed = () => Object.assign(slow, { frames: 0, since: performance.now(), count: 0, fast: 0 });
    document.addEventListener('visibilitychange', resetSpeed, { signal });
    window.addEventListener('focus', resetSpeed, { signal });
    window.addEventListener('blur', resetSpeed, { signal });
    const watchSpeed = () => {
      if (document.visibilityState !== 'visible' || !document.hasFocus()) { resetSpeed(); return; }
      const now = performance.now(), ms = now - slow.since;
      slow.frames++;
      if (ms < 3000) return;
      if (!isGameplaySample(true, true, ms)) { resetSpeed(); return; }
      const fps = slow.frames * 1000 / ms;
      let next = reduceBudget(budget, fps, forced);
      let nextDetail = reduceSceneDetail(detail, fps);
      if (nextDetail === 'minimum' && fps < 12 && next.pixelRatio > 0.65) {
        next = { ...next, pixelRatio: 0.65 };
      }
      const slower = next !== budget || nextDetail !== detail;
      slow.count = slower ? slow.count + 1 : 0;
      slow.fast = !slower && fps >= 52 && now >= recoverAfter ? slow.fast + 1 : 0;
      Object.assign(slow, { frames: 0, since: now });
      if (slow.count >= 2) {
        recoverAfter = now + 12000;
      } else if (slow.fast >= 3) {
        // Netteté en priorité, ensuite détails lointains puis ombres.
        next = recoverBudget(budget, preferredBudget, fps, detail === preferredDetail);
        nextDetail = next.pixelRatio === preferredBudget.pixelRatio
          ? recoverSceneDetail(detail, preferredDetail, fps) : detail;
        recoverAfter = now + 3000;
      } else return;
      if (budget.pixelRatio !== next.pixelRatio) renderer.setPixelRatio(next.pixelRatio);
      if (budget.shadows !== next.shadows) {
        sun.castShadow = next.shadows;
        renderer.shadowMap.enabled = next.shadows;
        renderer.shadowMap.needsUpdate = next.shadows;
      }
      if (detail !== nextDetail) {
        detail = nextDetail;
        Object.assign(profile, sceneProfile(detail, touch));
        opt.invalidate();
      }
      budget = next;
      resetSpeed();
    };

    const clock = new THREE.Clock();
    renderer.setAnimationLoop(() => {
      const frameStart = performance.now();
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
      watchSpeed();
      updateView();
      // marge : un bâtiment juste hors champ garde son ombre dans l'image
      opt.update(camera, budget.shadows ? 40 : 0);
      if (sun.castShadow) lightShadows(shift?.position ?? walk.player.position);
      const renderStart = performance.now();
      renderer.render(scene, camera);
      if (stats) {
        stats.update += renderStart - frameStart;
        stats.draw += performance.now() - renderStart;
      }
      if (stats && ++stats.frames && performance.now() - stats.since >= 1000) {
        const fps = Math.round(stats.frames * 1000 / (performance.now() - stats.since));
        document.title = `${fps} img/s · ${(renderer.info.render.triangles / 1e6).toFixed(2)} M · ${renderer.info.render.calls} appels · ${detail} · ${pairs.size} silhouettes · ${traffic.count} véhicules · ${facadeChunks} lots de façades · ${vehicles.count} véhicules détaillés · circulation ${(stats.traffic / stats.frames).toFixed(1)} ms · simulation ${(stats.update / stats.frames).toFixed(1)} ms · rendu CPU ${(stats.draw / stats.frames).toFixed(1)} ms`;
        Object.assign(stats, { frames: 0, traffic: 0, update: 0, draw: 0, since: performance.now() });
      }
    });
    events.onReady();
  }

  start().catch((error: unknown) => {
    if (!signal.aborted) { console.error(error); events.onError(classifyStartupError(error)); }
  });

  return () => {
    abort.abort();
    renderer.setAnimationLoop(null);
    controls.dispose();
    draco.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    renderer.domElement.remove();
  };
}
