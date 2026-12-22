// Scène Three.js du quartier : chargement, boucle de rendu, sauvegarde de la position.
import * as THREE from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createCrowd, loadCharacters } from './crowd';
import { createInteractions, type Dialogue } from './interact';
import { optimize } from './optimize';
import { loadSave, writeSave } from './save';
import { createWalk } from './walk';

export type GameEvents = {
  onProgress: (megabytes: number) => void;
  onReady: () => void;
  onError: (message: string) => void;
  onDialogue: (dialogue: Dialogue | null) => void;
};

const START = { x: 80, z: -118.5, yaw: Math.PI * 0.75 };

/** Monte le jeu dans `container` et renvoie la fonction qui le démonte. */
export function createGame(container: HTMLElement, events: GameEvents) {
  const abort = new AbortController();
  const { signal } = abort;
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.setSize(container.clientWidth, container.clientHeight);
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#b9c4cc');
  scene.add(new THREE.HemisphereLight('#dfeaf5', '#8a6a4a', 2.0));
  const sun = new THREE.DirectionalLight('#fff1d8', 2.2);
  sun.position.set(120, 200, 80);
  scene.add(sun);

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
    const [gltf, characters] = await Promise.all([
      loader.loadAsync('/assets/quartier.glb', (e) => events.onProgress(e.loaded / 1e6)),
      loadCharacters(loader),
    ]);
    if (signal.aborted) return;
    gltf.scene.updateMatrixWorld(true);
    const crowd = createCrowd(gltf.scene, characters);
    const opt = await optimize(gltf.scene);
    const walk = await createWalk(crowd, camera, controls, renderer.domElement, loadSave() ?? START, signal);
    const talk = await createInteractions(characters, walk, events.onDialogue, signal);
    if (signal.aborted) return;
    scene.add(opt.object, crowd.object, talk.object);

    const save = () => {
      const { x, z } = walk.player.position;
      writeSave({ x, z, yaw: walk.player.rotation.y });
    };
    const saving = window.setInterval(save, 3000);
    window.addEventListener('pagehide', save, { signal });
    signal.addEventListener('abort', () => { window.clearInterval(saving); save(); });

    const clock = new THREE.Clock();
    renderer.setAnimationLoop(() => {
      const dt = Math.min(clock.getDelta(), 0.05);
      walk.update(dt);
      talk.update(dt);
      opt.update(camera);
      renderer.render(scene, camera);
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
