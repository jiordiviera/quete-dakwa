// Marche à la troisième personne : clavier, caméra suiveuse, murs des bâtiments.
import * as THREE from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { createCrowd, Blocked } from './crowd';
import type { Save } from './save';

type Point = [number, number];
type Polygon = { ext: Point[]; holes?: Point[][] };
type District = { buildings: Polygon[]; sidewalk: Polygon[]; lines: { kind: string; coords: Point[] }[] };

const WALK = 1.5, RUN = 4.5;      // m/s
const RADIUS = 0.35;              // m, épaisseur du personnage
const FRONT = 0.9;                // m, étals et vitrines qui dépassent des façades
const CAMERA_MARGIN = 0.5;        // m, écart entre la caméra et une façade
const SIDEWALK = 0.16;            // hauteur des trottoirs (blender/generators/city.py)
const HALF = 250;                 // limite de la zone détaillée

// x,y Blender (plan du sol) -> x,z three : z = -y
const shape = (p: Polygon) => ({ rings: [p.ext, ...(p.holes || [])], box: new THREE.Box2().setFromPoints(p.ext.map(([x, y]) => new THREE.Vector2(x, y))) });

function inside(shapes: ReturnType<typeof shape>[], x: number, y: number) {
  return shapes.some(({ rings, box }) => {
    if (x < box.min.x || x > box.max.x || y < box.min.y || y > box.max.y) return false;
    let hit = false;  // règle pair/impair : les cours intérieures restent libres
    for (const ring of rings) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i], [xj, yj] = ring[j];
        if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) hit = !hit;
      }
    }
    return hit;
  });
}

// Recovery for legacy saves only. The regular movement/camera and mission
// positions are unchanged.
export function exitStreetProp(x:number,z:number,blocked:Blocked) {
  for (let r=.15;r<=1.50;r+=.15) for(let i=0;i<16;i++){
    const a=i*Math.PI/8, px=x+Math.sin(a)*r,pz=z+Math.cos(a)*r;
    if (!blocked(px,pz)) return {x:px,z:pz};
  }
  return null;
}

export async function createWalk(
  crowd: ReturnType<typeof createCrowd>, camera: THREE.PerspectiveCamera, controls: OrbitControls,
  dom: HTMLElement, spawn: Save, signal: AbortSignal, data: District,
) {
  const buildings = data.buildings.map(shape), sidewalks = data.sidewalk.map(shape);
  const walls = data.lines.filter((l) => l.kind === 'wall').flatMap((l) => l.coords.slice(1).map((b, i) =>
    new THREE.Line3(new THREE.Vector3(l.coords[i][0], 0, -l.coords[i][1]), new THREE.Vector3(b[0], 0, -b[1]))));
  const point = new THREE.Vector3(), nearest = new THREE.Vector3();
  const atWall: Blocked = (x, z) => walls.some((w) => w.closestPointToPoint(point.set(x, 0, z), true, nearest).distanceTo(point) < RADIUS);
  const nearBuilding = (x: number, z: number, r: number) => [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r], [r * 0.7, r * 0.7], [-r * 0.7, r * 0.7], [r * 0.7, -r * 0.7], [-r * 0.7, -r * 0.7]]
    .some(([dx, dz]) => inside(buildings, x + dx, -(z + dz)));
  const streetObstacles: THREE.Box2[] = [];
  const propCollides = (x:number,z:number) => streetObstacles.some(b=>x>b.min.x-RADIUS&&x<b.max.x+RADIUS&&z>b.min.y-RADIUS&&z<b.max.y+RADIUS);
  const blocked: Blocked = (x, z) => propCollides(x,z) || Math.abs(x) > HALF || Math.abs(z) > HALF || atWall(x, z) || nearBuilding(x, z, FRONT);

  const player = new THREE.Object3D();
  crowd.plan(blocked, (x, z) => inside(sidewalks, x, -z));
  const keys = new Set<string>();
  let active = false, yaw = spawn.yaw, pitch = 0.14, distance = 4.1, drag: number[] | null = null;
  let stick = { x: 0, y: 0 };   // joystick tactile
  player.position.set(spawn.x, 0, spawn.z);
  player.rotation.y = yaw;

  addEventListener('keydown', (e) => {
    if (e.code === 'KeyV' && !e.repeat) setActive(!active);
    keys.add(e.code);
    if (active && /^(Arrow|Space)/.test(e.code)) e.preventDefault();
  }, { signal });
  addEventListener('keyup', (e) => keys.delete(e.code), { signal });
  addEventListener('blur', () => { keys.clear(); stick = { x: 0, y: 0 }; }, { signal });
  addEventListener('quete:manche', (e) => { stick = (e as CustomEvent<{ x: number; y: number }>).detail; }, { signal });
  addEventListener('quete:survol', () => setActive(!active), { signal });
  dom.addEventListener('pointerdown', (e) => { drag ??= [e.clientX, e.clientY, e.pointerId]; }, { signal });
  const release = (e: PointerEvent) => { if (drag?.[2] === e.pointerId) drag = null; };
  addEventListener('pointerup', release, { signal });
  addEventListener('pointercancel', release, { signal });
  addEventListener('pointermove', (e) => {
    if (!active || !drag || drag[2] !== e.pointerId) return;
    yaw -= (e.clientX - drag[0]) * 0.005;
    pitch = THREE.MathUtils.clamp(pitch + (e.clientY - drag[1]) * 0.004, -0.1, 1.1);
    drag = [e.clientX, e.clientY, e.pointerId];
  }, { signal });
  dom.addEventListener('wheel', (e) => {
    if (active) distance = THREE.MathUtils.clamp(distance + Math.sign(e.deltaY) * 0.5, 2, 12);
  }, { signal });

  const saved = { position: new THREE.Vector3(), target: new THREE.Vector3() };
  function setActive(on: boolean) {
    if (on === active) return;
    active = on;
    if (on) { saved.position.copy(camera.position); saved.target.copy(controls.target); }
    else { camera.position.copy(saved.position); controls.target.copy(saved.target); }
    controls.enabled = !on;
    if (!on) controls.update();
  }

  const down = (...codes: string[]) => (codes.some((c) => keys.has(c)) ? 1 : 0);

  function update(dt: number) {
    crowd.update(dt, camera);
    if (!active) { crowd.player(player.position, player.rotation.y, 0, dt); return; }
    // codes physiques : ZQSD sur AZERTY = WASD sur QWERTY
    const push = Math.hypot(stick.x, stick.y) > 0.2 ? stick : { x: 0, y: 0 };   // zone morte
    const forward = down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown') - push.y;
    const side = down('KeyD') - down('KeyA') + push.x;
    const running = !!down('ShiftLeft', 'ShiftRight') || Math.hypot(push.x, push.y) > 0.95;
    yaw += (down('ArrowLeft') - down('ArrowRight')) * 1.8 * dt;
    const move = new THREE.Vector2(side, -forward);  // repère caméra (x, z)
    const y = inside(sidewalks, player.position.x, -player.position.z) ? SIDEWALK : 0;
    if (move.lengthSq()) {
      const speed = running ? RUN : WALK;
      move.normalize().rotateAround(new THREE.Vector2(), -yaw).multiplyScalar(speed * dt);
      const p = player.position;
      if (!blocked(p.x + move.x, p.z)) p.x += move.x;  // axes séparés : on glisse le long des murs
      if (!blocked(p.x, p.z + move.y)) p.z += move.y;
      const heading = Math.atan2(-move.x, -move.y);
      const turn = Math.atan2(Math.sin(heading - player.rotation.y), Math.cos(heading - player.rotation.y));
      player.rotation.y += turn * Math.min(1, dt * 12);
    }
    player.position.y = y;
    const pace = move.lengthSq() ? (running ? RUN : WALK) : 0;
    crowd.player(player.position, player.rotation.y, pace, dt);

    const head = player.position.clone().add(new THREE.Vector3(0, 1.32, 0));
    const offset = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    let reach = distance;  // la caméra ne traverse pas les murs
    for (let d = 0.5; d <= distance; d += 0.25) {
      const x = head.x + offset.x * d, z = head.z + offset.z * d;
      if (head.y + offset.y * d < 3.5 && nearBuilding(x, z, CAMERA_MARGIN)) { reach = Math.max(0.8, d - 0.25); break; }
    }
    camera.position.copy(head).addScaledVector(offset, reach);
    camera.position.y += (distance - reach) * 0.3;  // gêné par un mur : on passe au-dessus
    // Lead room: read approaching storefronts without moving the player collider.
    const lead = Math.min(1.1, reach * 0.25);
    camera.lookAt(head.x - Math.sin(yaw) * lead, head.y + 0.05, head.z - Math.cos(yaw) * lead);
  }

  /** Pose le joueur et tourne la caméra vers ce qu'il doit voir. */
  function place(x: number, z: number, look: THREE.Vector3) {
    player.position.set(x, 0, z);
    yaw = Math.atan2(x - look.x, z - look.z);
    player.rotation.y = yaw;
  }

  setActive(true);
  const ground = (x: number, z: number) => (inside(sidewalks, x, -z) ? SIDEWALK : 0);
  function addStreetObstacles(boxes: THREE.Box2[]) {
    streetObstacles.push(...boxes);
    // An old save may be exactly where a newly added cooler or crate sits.
    // Avoid trapping it in a solid prop: keep the original position whenever
    // possible, otherwise nudge to the first free point in its immediate vicinity.
    if (!propCollides(player.position.x, player.position.z)) return;
    const {x,z}=player.position;
    const exit=exitStreetProp(x,z,blocked);
    if(exit){player.position.set(exit.x,ground(exit.x,exit.z),exit.z);return;}
    // Never trap a historic save if a narrow passage has no nearby exit.
    for(let i=streetObstacles.length-1;i>=0;i--){
      const b=streetObstacles[i];
      if(x>b.min.x-RADIUS&&x<b.max.x+RADIUS&&z>b.min.y-RADIUS&&z<b.max.y+RADIUS)streetObstacles.splice(i,1);
    }
  }
  return { player, update, place, setActive, blocked, ground, addStreetObstacles, get active() { return active; } };
}
