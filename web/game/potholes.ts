// Nids-de-poule de la journée de benskineur. Positions ARTISTIC, tirées d'une graine fixe :
// les mêmes trous d'une partie à l'autre, pour qu'on apprenne à les éviter.
import * as THREE from 'three';

export type Pothole = { x: number; z: number; radius: number };
type Road = { width: number; coords: [number, number][] };

const EVERY = 28;   // m de rue entre deux tirages
const CHANCE = 0.6;

export function createPotholes(
  roads: Road[], walk: { blocked(x: number, z: number): boolean; ground(x: number, z: number): number },
  clear: { x: number; z: number },
) {
  let seed = 7;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const holes: (Pothole & { y: number; turn: number })[] = [];
  for (const road of roads) {
    let next = EVERY * random();
    for (let i = 1; i < road.coords.length; i++) {
      const [ax, ay] = road.coords[i - 1], [bx, by] = road.coords[i];
      const length = Math.hypot(bx - ax, by - ay);
      for (; next < length; next += EVERY * (0.6 + random() * 0.8)) {
        const keep = random() < CHANCE, radius = 0.55 + random() * 0.45;
        const off = (random() * 2 - 1) * Math.max(0, road.width / 2 - radius - 0.3), turn = random() * Math.PI;
        const x = ax + (bx - ax) * next / length - (by - ay) / length * off;
        const z = -(ay + (by - ay) * next / length + (bx - ax) / length * off);
        if (!keep || Math.hypot(x, z) > 200 || Math.hypot(x - clear.x, z - clear.z) < 15 || walk.blocked(x, z)) continue;
        if (walk.ground(x, z) > 0.05 || holes.some((h) => Math.hypot(h.x - x, h.z - z) < 4)) continue;
        holes.push({ x, z, y: walk.ground(x, z), radius, turn });
      }
      next -= length;
    }
  }

  // contour irrégulier : un cercle dont chaque sommet est un peu rentré ou sorti
  const blob = () => {
    const shape = new THREE.CircleGeometry(1, 11).rotateX(-Math.PI / 2);
    const at = shape.getAttribute('position');
    for (let i = 1; i < at.count; i++) {
      const k = i === at.count - 1 ? 1 : i, wobble = 1 + 0.22 * Math.sin(k * 2.7) * Math.cos(k * 1.3);
      at.setXYZ(i, at.getX(i) * wobble, 0, at.getZ(i) * wobble);
    }
    return shape;
  };
  const object = new THREE.Group();
  const up = new THREE.Vector3(0, 1, 0), turn = new THREE.Quaternion(), matrix = new THREE.Matrix4();
  // bord de latérite, puis fond sombre par-dessus
  for (const [color, scale, lift] of [['#9a6b4a', 1.3, 0.02], ['#2b1f19', 0.95, 0.03]] as const) {
    const mesh = new THREE.InstancedMesh(blob(), new THREE.MeshLambertMaterial({ color, polygonOffset: true, polygonOffsetFactor: -2 }), holes.length);
    holes.forEach((h, i) => {
      turn.setFromAxisAngle(up, h.turn);
      matrix.compose(new THREE.Vector3(h.x, h.y + lift, h.z), turn, new THREE.Vector3(h.radius * scale, 1, h.radius * scale * 0.75));
      mesh.setMatrixAt(i, matrix);
    });
    mesh.receiveShadow = true;
    object.add(mesh);
  }

  /** Le trou sous le point donné, s'il y en a un. */
  const at = (x: number, z: number): Pothole | undefined => holes.find((h) => Math.hypot(h.x - x, h.z - z) < h.radius);
  return { object, at };
}
