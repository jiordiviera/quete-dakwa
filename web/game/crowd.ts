// Marche animée sans squelette : jambes et bras sont déformés dans le nuanceur de sommets.
import * as THREE from 'three';
import type { GLTF, GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';

const SIDEWALK = 0.16, REACH = 14, SPEED = 1.15, STEP = 4.2;  // m, m, m, m/s, rad/m

const DEFORM = /* glsl */`
attribute vec2 gait;          // phase, amplitude
uniform float height, skirt, armFloor, hem;  // taille ; 1 = robe ou pagne ; bas des bras ; marge du tissu
vec3 swing(vec3 v, float pivot, float angle) {   // rotation autour d'un axe horizontal gauche-droite
  float c = cos(angle), s = sin(angle), y = v.y - pivot;
  return vec3(v.x, pivot + y * c - v.z * s, y * s + v.z * c);
}
vec3 walkPose(vec3 p, bool isNormal, vec3 at) {
  float h = at.y / height, side = sign(at.x);
  // le bras s'écarte davantage du corps à mesure qu'il descend (mesuré sur les modèles)
  float inner = mix(0.19, 0.15, smoothstep(0.45, 0.72, h)) + hem * (1.0 - smoothstep(0.54, 0.62, h));
  float arm = smoothstep(inner - 0.012, inner + 0.012, abs(at.x)) * smoothstep(armFloor, armFloor + 0.03, h)
    * (1.0 - smoothstep(0.70, 0.82, h));
  float leg = (1.0 - smoothstep(0.43, 0.53, h)) * (1.0 - arm);
  float spread = mix(1.0, 0.3, skirt);                       // la robe bouge peu
  float mixSide = mix(side, clamp(at.x / 0.12, -1.0, 1.0), skirt);  // et ne se déchire pas
  float hipY = 0.52 * height, kneeY = 0.28 * height, shoulderY = 0.80 * height;
  vec3 v = isNormal ? p + vec3(0.0, hipY, 0.0) : p;
  float knee = max(0.0, cos(gait.x) * side) * 0.9 * gait.y * (1.0 - smoothstep(0.24, 0.31, h)) * (1.0 - skirt);
  v = swing(v, isNormal ? hipY : kneeY, -knee * leg);
  v = swing(v, hipY, sin(gait.x) * mixSide * 0.45 * spread * gait.y * leg);
  if (arm > 0.0) v = swing(v, isNormal ? hipY : shoulderY, -sin(gait.x) * side * 0.35 * gait.y * arm);
  return isNormal ? v - vec3(0.0, hipY, 0.0) : v;
}
`;

type Actor = { root: THREE.Object3D; mixer: THREE.AnimationMixer; actions: Record<string, THREE.AnimationAction>; smooth?: number };
type Model = ReturnType<typeof staticModel>;
type Walker = {
  model: Model; home: THREE.Vector3; yaw: number; scale: number;
  offset: number; dir: number; min: number; max: number; phase: number; y: number;
};
export type Blocked = (x: number, z: number) => boolean;

function animated(material: THREE.Material, height: number, skirt: number) {
  // sous la taille, un tissu large n'est pas un bras : seule la peau y suit le balancement
  const armFloor = /skin/.test(material.name) ? 0.33 : skirt ? 0.56 : 0.44;
  const m = material.clone();
  m.onBeforeCompile = (shader: THREE.WebGLProgramParametersWithUniforms) => {
    shader.uniforms.height = { value: height };
    shader.uniforms.skirt = { value: skirt };
    shader.uniforms.armFloor = { value: armFloor };
    shader.uniforms.hem = { value: /skin/.test(material.name) ? 0 : 0.03 };
    shader.vertexShader = DEFORM + shader.vertexShader
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = walkPose(objectNormal, true, position);')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = walkPose(transformed, false, position);');
  };
  m.customProgramCacheKey = () => 'walk';
  return m;
}

const nameOf = (o: THREE.Object3D): string => o.userData?.name || o.name;
const meshesOf = (o: THREE.Object3D) => {
  const out: THREE.Mesh<THREE.BufferGeometry, THREE.Material>[] = [];
  o.traverse((c) => { if ((c as THREE.Mesh).isMesh) out.push(c as THREE.Mesh<THREE.BufferGeometry, THREE.Material>); });
  return out;
};

/** Charge les personnages squelettés (blender/scripts/build_characters.py). */
export async function loadCharacters(loader: GLTFLoader, base = '/assets/characters/', signal?: AbortSignal) {
  const response = await fetch(base + 'index.json', { signal });
  if (!response.ok) throw new Error('Catalogue des personnages indisponible');
  const index = await response.json();
  return Promise.all((index.files as string[]).map((file) => loader.loadAsync(base + file)));
}

// près de la caméra : vrai squelette ; plus loin : déformation dans le nuanceur, bien moins coûteuse
const SKIRT = [true, false, false, true, false, true];   // même ordre que les fichiers

function staticModel(gltf: GLTF, skirt: boolean) {
  let height = 0;
  const parts = meshesOf(gltf.scene).map((mesh) => {
    const geometry = mesh.geometry.clone();
    geometry.deleteAttribute('skinIndex');
    geometry.deleteAttribute('skinWeight');
    geometry.computeBoundingBox();
    height = Math.max(height, geometry.boundingBox!.max.y);
    return { geometry, material: mesh.material };
  });
  return { parts, height, skirt: skirt ? 1 : 0, gltf };
}

function rigged(model: Model): Actor {
  const root = cloneSkeleton(model.gltf.scene);
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.frustumCulled = false; });
  const mixer = new THREE.AnimationMixer(root);
  const actions = Object.fromEntries(model.gltf.animations.map((clip) => [clip.name, mixer.clipAction(clip)]));
  for (const action of Object.values(actions)) { action.play(); action.setEffectiveWeight(0); }
  return { root, mixer, actions };
}

/** clip : poids de chaque animation ; rate : vitesse de lecture. */
function play(actor: Actor, weights: Record<string, number>, rate: number, dt: number) {
  for (const [name, action] of Object.entries(actor.actions)) action.setEffectiveWeight(weights[name] || 0);
  actor.mixer.timeScale = rate;
  actor.mixer.update(dt);
}

/** Retire les passants « walk » du GLB et les remplace par des marcheurs animés (avant optimize). */
export function createCrowd(root: THREE.Object3D, characters: GLTF[],
  profile = { crowdDistance: 90, bonesNear: 18, bonesMax: 16 }, extraHero: GLTF | null = null) {
  const persons = root.children.filter((o) => /^CHR_(walk|stand)_/.test(nameOf(o)));
  const models = characters.map((gltf, i) => staticModel(gltf, SKIRT[i]));
  const movers = persons.filter((o) => /^CHR_walk/.test(nameOf(o)));
  const walkers: Walker[] = movers.map((o, i) => {
    root.remove(o);
    return { model: models[i % models.length], home: o.position.clone(), yaw: o.rotation.setFromQuaternion(o.quaternion, 'YXZ').y,
      scale: o.scale.x, offset: 0, dir: 1, min: 0, max: 0, phase: i * 1.7, y: 0 };
  });

  const object = new THREE.Group();
  function makeActor(model: Model, count: number) {
    const gait = new THREE.InstancedBufferAttribute(new Float32Array(count * 2), 2).setUsage(THREE.DynamicDrawUsage);
    const meshes = model.parts.map(({ geometry, material }) => {
      const g = geometry.clone();
      g.setAttribute('gait', gait);
      const mesh = new THREE.InstancedMesh(g, animated(material, model.height, model.skirt), count);
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      object.add(mesh);
      return mesh;
    });
    return { meshes, gait };
  }
  const actors = new Map(models.map((m) => [m, makeActor(m, walkers.filter((w) => w.model === m).length || 1)]));
  const hero = rigged(extraHero ? staticModel(extraHero, false) : models[4 % models.length]);
  object.add(hero.root);
  const pools = new Map<Model, Actor[]>(models.map((m) => [m, []]));

  const dummy = new THREE.Object3D();
  type Instanced = ReturnType<typeof makeActor>;
  function write(actor: Instanced, i: number, x: number, y: number, z: number, yaw: number, scale: number, phase: number, amplitude: number) {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    for (const mesh of actor.meshes) mesh.setMatrixAt(i, dummy.matrix);
    actor.gait.setXY(i, phase, amplitude);
  }
  const commit = (actor: Instanced, count: number) => {
    for (const mesh of actor.meshes) { mesh.count = count; mesh.instanceMatrix.needsUpdate = true; }
    actor.gait.needsUpdate = true;
  };

  /** Longueur libre de chaque trajet, une fois les collisions connues. */
  function plan(blocked: Blocked, onSidewalk: Blocked) {
    for (const w of walkers) {
      const dx = -Math.sin(w.yaw), dz = -Math.cos(w.yaw);
      const free = (sign: number) => {
        let d = 0;
        while (d < REACH && !blocked(w.home.x + dx * sign * (d + 0.5), w.home.z + dz * sign * (d + 0.5))) d += 0.5;
        return d;
      };
      w.max = free(1);
      w.min = -free(-1);
      w.y = onSidewalk(w.home.x, w.home.z) ? SIDEWALK : 0;
    }
  }

  function update(dt: number, camera: THREE.Camera) {
    const used = new Map<Model, number>(), boned = new Map<Model, number>();
    let bones = 0;
    for (const w of walkers) {
      const moving = w.max - w.min > 1;
      if (moving) {
        w.offset += w.dir * SPEED * dt;
        if (w.offset > w.max) { w.offset = w.max; w.dir = -1; }
        if (w.offset < w.min) { w.offset = w.min; w.dir = 1; }
        w.phase += SPEED * dt * STEP;
      }
      const x = w.home.x - Math.sin(w.yaw) * w.offset, z = w.home.z - Math.cos(w.yaw) * w.offset;
      const distance = Math.hypot(camera.position.x - x, camera.position.z - z);
      const yaw = w.dir > 0 ? w.yaw : w.yaw + Math.PI;
      if (distance > profile.crowdDistance) continue;
      if (distance < profile.bonesNear && bones < profile.bonesMax) {
        const pool = pools.get(w.model)!, k = boned.get(w.model) || 0;
        if (k === pool.length) { pool.push(rigged(w.model)); object.add(pool[k].root); }
        const actor = pool[k];
        boned.set(w.model, k + 1);
        bones++;
        actor.root.visible = true;
        actor.root.position.set(x, w.y, z);
        actor.root.rotation.y = yaw;
        actor.root.scale.setScalar(w.scale);
        // l'instant de l'animation vient du marcheur, pour ne pas sauter d'un passant à l'autre
        for (const action of Object.values(actor.actions)) action.time = (w.phase / (2 * Math.PI) * action.getClip().duration) % action.getClip().duration;
        play(actor, moving ? { walk: 1 } : { idle: 1 }, 0, 0);
        continue;
      }
      const i = used.get(w.model) || 0;
      used.set(w.model, i + 1);
      write(actors.get(w.model)!, i, x, w.y, z, yaw, w.scale, w.phase, moving ? 1 : 0);
    }
    for (const [model, actor] of actors) commit(actor, used.get(model) || 0);
    for (const [model, pool] of pools) for (let k = boned.get(model) || 0; k < pool.length; k++) pool[k].root.visible = false;
  }

  /** speed en m/s : 0 au repos, puis marche ou course. */
  function player(position: THREE.Vector3, yaw: number, speed: number, dt: number) {
    hero.root.position.copy(position);
    hero.root.rotation.y = yaw;
    hero.smooth = (hero.smooth || 0) + (speed - (hero.smooth || 0)) * Math.min(1, dt * 8);
    const v = hero.smooth, walking = Math.min(1, v / 1.5), running = THREE.MathUtils.clamp((v - 1.5) / 3, 0, 1);
    const weights = { idle: 1 - walking, walk: walking * (1 - running), run: running };
    // cadence proportionnelle à la vitesse, pour limiter le glissement des pieds
    play(hero, weights, running > 0.5 ? v / 4.2 : Math.max(0.8, v / 1.3), dt);
  }

  return { object, plan, update, player, walkers };
}
