import * as THREE from 'three';
import { BIKE_MAX, type Point2 } from './movement.ts';

type Road = { width: number; coords: [number, number][] };
type Surface = {
  ground(x: number, z: number): number;
  collision: { clearFixed(point: Point2, radius: number): boolean };
};
export type Pothole = Point2 & { radius: number; turn: number };
const ASPECT = .76;
const RIM = 1.24;
const SAFE = 3.5;

/** Intensité continue au-dessus de 12,6 km/h. */
export function roughness(speed: number, radius: number) {
  return Math.min(1, Math.max(0, (Math.abs(speed) - SAFE) / (BIKE_MAX - SAFE))) * radius;
}

/** Entrée dans l'ellipse ouverte. Un départ dans le creux ne redéclenche rien. */
export function enters(h: Pothole, a: Point2, b: Point2) {
  const c = Math.cos(h.turn), s = Math.sin(h.turn);
  const x = c * (a.x - h.x) - s * (a.z - h.z);
  const z = (s * (a.x - h.x) + c * (a.z - h.z)) / ASPECT;
  const dx = c * (b.x - a.x) - s * (b.z - a.z);
  const dz = (s * (b.x - a.x) + c * (b.z - a.z)) / ASPECT;
  const rr = h.radius ** 2, length2 = dx * dx + dz * dz;
  if (!length2 || x*x + z*z < rr) return false;
  const t = Math.max(0, Math.min(1, -(x*dx + z*dz) / length2));
  return (x + t*dx)**2 + (z + t*dz)**2 < rr;
}

export function placeHoles(roads: Road[], walk: Surface, start: Point2, stops: readonly Point2[]) {
  let seed = 7;
  const random = () => (seed = seed * 48271 % 2147483647) / 2147483647;
  const holes: Pothole[] = [];
  for (const road of roads) {
    let next = 7 * random();
    for (let i = 1; i < road.coords.length; i++) {
      const [ax, ay] = road.coords[i - 1], [bx, by] = road.coords[i];
      const length = Math.hypot(bx - ax, by - ay);
      for (; next < length; next += 7 * (.6 + random() * .8)) {
        const keep = random() < .6, radius = .55 + random() * .45, margin = radius * RIM;
        const off = (random()*2 - 1) * Math.max(0, road.width/2 - margin - .45);
        const turn = random() * Math.PI;
        if (!keep || road.width < 2*margin + 1.5 || Math.min(next, length-next) < margin) continue;
        const x = ax + ((bx-ax)*next - (by-ay)*off) / length;
        const z = -ay - ((by-ay)*next + (bx-ax)*off) / length;
        const near = (p: Point2, gap: number) => Math.hypot(x-p.x, z-p.z) < margin + gap;
        if (Math.hypot(x,z) > 200 || near(start,15) || stops.some(p => near(p,3.4))
          || holes.some(p => near(p,12)) || !walk.collision.clearFixed({x,z}, margin)) continue;
        let clear = walk.ground(x,z) === 0;
        for (let j = 0; clear && j < 12; j++) {
          const a = j*Math.PI/6, px = x + margin*Math.cos(a), pz = z + margin*Math.sin(a);
          clear = walk.ground(px,pz) === 0 && walk.collision.clearFixed({x:px,z:pz},0);
        }
        if (clear) holes.push({ x, z, turn, radius });
      }
      next -= length;
    }
  }
  return holes;
}

// Lèvre ébréchée, paroi inclinée et fond décentré, au-dessus du maillage routier.
function crater() {
  const vertices: number[] = [], colors: number[] = [], indices: number[] = [];
  const count = 18;
  for (const [ring, height, tint] of [[1.15,.016,0x645c54],[.99,.052,0x978477],[.66,.018,0x443930],[.12,.014,0x292621]]) {
    for (let i = 0; i < count; i++) {
      const a = i * 2*Math.PI/count, k = ring * (1 + .07*Math.sin(i*2.7));
      vertices.push(Math.cos(a)*k + (1-ring)*.12,height,Math.sin(a)*k*ASPECT);
      const color = new THREE.Color(tint).multiplyScalar(.82 + .18*Math.cos(a+.6) + .09*Math.sin(i*7));
      colors.push(color.r,color.g,color.b);
    }
  }
  for (let i=0; i<count; i++) {
    for (let row=0; row<3; row++) {
      const a=row*count+i, b=row*count+(i+1)%count;
      indices.push(a,a+count,b,b,a+count,b+count);
    }
    if (i>0 && i<count-1) indices.push(3*count,3*count+i+1,3*count+i);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function createPotholes(roads: Road[], walk: Surface, start: Point2, stops: readonly Point2[]) {
  const holes = placeHoles(roads,walk,start,stops);
  const object = new THREE.InstancedMesh(crater(),new THREE.MeshLambertMaterial({vertexColors:true}),holes.length);
  const pose = new THREE.Object3D();
  holes.forEach((h,i) => {
    pose.position.set(h.x,0,h.z);
    pose.rotation.y=h.turn;
    pose.scale.set(h.radius,1,h.radius);
    pose.updateMatrix();
    object.setMatrixAt(i,pose.matrix);
  });
  object.receiveShadow=true;
  const crossing = (a: Point2,b: Point2) => holes.find(h => enters(h,a,b));
  return { object, crossing };
}
