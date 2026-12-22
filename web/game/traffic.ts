// Circulation : les véhicules « traffic » du quartier roulent sur leur rue (voie de droite conservée).
// Simplification assumée : pas de priorité aux carrefours, les flux se croisent sans s'arrêter.
import * as THREE from 'three';

type Road = { osm_id: number; coords: [number, number][]; oneway: string | null };
type Path = { road: Road; points: THREE.Vector2[]; at: number[]; length: number; oneway: number };
type Vehicle = {
  object: THREE.Object3D; path: Path; s: number; lat: number; dir: number;
  speed: number; cruise: number; size: number; heading0: number; quaternion0: THREE.Quaternion; y: number;
};

const SPEED: Record<string, number> = { mototaxi: 6.5, moto: 6.5, taxi: 5.5, car: 5.5, minibus: 4.5, truck: 4 };
const LENGTH: Record<string, number> = { mototaxi: 2.2, moto: 2.2, minibus: 5.5, truck: 7 };
const UP = new THREE.Vector3(0, 1, 0);

/** Route en repère three (x, z = -y Blender), avec l'abscisse de chaque sommet. */
function toPath(road: Road): Path {
  const points = road.coords.map(([x, y]) => new THREE.Vector2(x, -y));
  const at = [0];
  for (let i = 1; i < points.length; i++) at.push(at[i - 1] + points[i].distanceTo(points[i - 1]));
  return { road, points, at, length: at[at.length - 1], oneway: road.oneway === 'yes' ? 1 : road.oneway === '-1' ? -1 : 0 };
}

/** Position et tangente à l'abscisse s. */
function sample(path: Path, s: number, point: THREE.Vector2, tangent: THREE.Vector2) {
  let i = 1;
  while (i < path.at.length - 1 && path.at[i] < s) i++;
  const span = path.at[i] - path.at[i - 1] || 1;
  tangent.subVectors(path.points[i], path.points[i - 1]).divideScalar(span);
  point.copy(path.points[i - 1]).addScaledVector(tangent, s - path.at[i - 1]);
}

/** Point de la route le plus proche : abscisse et écart latéral (positif à droite du tracé). */
function project(path: Path, p: THREE.Vector2) {
  let best = { s: 0, lat: 0, distance: Infinity };
  const d = new THREE.Vector2(), v = new THREE.Vector2();
  for (let i = 1; i < path.points.length; i++) {
    const a = path.points[i - 1];
    d.subVectors(path.points[i], a);
    const length = d.length();
    if (!length) continue;
    d.divideScalar(length);
    v.subVectors(p, a);
    const t = THREE.MathUtils.clamp(v.dot(d), 0, length);
    const distance = v.addScaledVector(d, -t).length();
    // vu de dessus, avec z vers le sud : la droite d'une tangente (x, z) est (-z, x)
    if (distance < best.distance) best = { s: path.at[i - 1] + t, lat: v.x * -d.y + v.y * d.x, distance };
  }
  return best;
}

const headingOf = (tangent: THREE.Vector2, dir: number) => Math.atan2(-tangent.x * dir, -tangent.y * dir);

export function createTraffic(
  root: THREE.Object3D, roads: Road[], refresh: (object: THREE.Object3D) => void, onHorn: () => void,
) {
  const paths = roads.filter((r) => r.coords.length > 1).map(toPath).filter((p) => p.length > 8);
  const point = new THREE.Vector2(), tangent = new THREE.Vector2();
  const vehicles: Vehicle[] = [];

  for (const object of root.children) {
    if (object.userData.role !== 'traffic' || !/^VEH_/.test(object.userData.name ?? object.name)) continue;
    const kind = String(object.userData.name ?? object.name).split('_')[1];
    const p = new THREE.Vector2(object.position.x, object.position.z);
    const own = paths.find((path) => path.road.osm_id === object.userData.road_osm_id);
    const path = own ?? paths.reduce((a, b) => (project(b, p).distance < project(a, p).distance ? b : a));
    const { s, lat, distance } = project(path, p);
    if (distance > 9) continue;
    sample(path, s, point, tangent);
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(object.quaternion);
    const dir = path.oneway || (forward.x * tangent.x + forward.z * tangent.y >= 0 ? 1 : -1);
    const cruise = (SPEED[kind] ?? 5) * (0.85 + Math.random() * 0.3);
    vehicles.push({
      object, path, s, lat, dir, speed: cruise, cruise, size: LENGTH[kind] ?? 4.2,
      heading0: headingOf(tangent, dir), quaternion0: object.quaternion.clone(), y: object.position.y,
    });
  }

  const turn = new THREE.Quaternion();
  let waited = 0, horn = 0;

  function update(dt: number, player: THREE.Vector3) {
    // files : véhicules d'une même rue et d'un même sens, triés dans le sens de la marche
    const lanes = new Map<string, Vehicle[]>();
    for (const v of vehicles) {
      const key = `${v.path.road.osm_id}:${v.dir}`;
      if (!lanes.has(key)) lanes.set(key, []);
      lanes.get(key)!.push(v);
    }
    let blockedByPlayer = false;
    horn -= dt;
    for (const lane of lanes.values()) {
      lane.sort((a, b) => (b.s - a.s) * a.dir);
      lane.forEach((v, i) => {
        let room = Infinity;
        for (let j = i - 1; j >= 0 && j >= i - 4; j--) {
          const other = lane[j];
          if (Math.abs(other.lat - v.lat) > 1.3) continue;
          room = (other.s - v.s) * v.dir - (other.size + v.size) / 2;
          break;
        }
        const dx = player.x - v.object.position.x, dz = player.z - v.object.position.z;
        sample(v.path, v.s, point, tangent);
        const ahead = (dx * tangent.x + dz * tangent.y) * v.dir, aside = Math.abs(dx * -tangent.y + dz * tangent.x);
        if (ahead > 0 && ahead < 8 && aside < 1.4 && ahead - v.size / 2 - 0.6 < room) {
          room = ahead - v.size / 2 - 0.6;
          if (v.speed < 0.5) blockedByPlayer = true;
        }
        const target = Math.min(v.cruise, Math.max(0, room - 0.8) * 1.2);
        v.speed += THREE.MathUtils.clamp(target - v.speed, -12 * dt, 2.5 * dt);
        if (v.speed < 0.02) return;
        v.s += v.dir * v.speed * dt;
        if (v.s > v.path.length || v.s < 0) {
          // bout de rue : demi-tour en double sens (on passe sur l'autre voie), sinon retour au début
          if (v.path.oneway) v.s -= v.dir * v.path.length;
          else { v.dir = -v.dir; v.lat = -v.lat; v.s = THREE.MathUtils.clamp(v.s, 0, v.path.length); }
        }
        sample(v.path, v.s, point, tangent);
        v.object.position.set(point.x - tangent.y * v.lat, v.y, point.y + tangent.x * v.lat);
        turn.setFromAxisAngle(UP, headingOf(tangent, v.dir) - v.heading0);
        v.object.quaternion.copy(v.quaternion0).premultiply(turn);
        refresh(v.object);
      });
    }
    waited = blockedByPlayer ? waited + dt : 0;
    if (waited > 1.2 && horn <= 0) { onHorn(); horn = 7; }
  }

  return { update, count: vehicles.length, vehicles };
}
