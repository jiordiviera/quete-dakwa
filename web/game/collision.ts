// Géométrie au sol. Un rectangle orienté peut aussi représenter un disque (demi-côtés nuls).
import type { Point2 } from './movement.ts';

export type Pose = Point2 & { yaw: number };
export type Body = {
  from: Pose; to: Pose; sweep: boolean;
  halfX: number; halfZ: number; radius: number;
  vehicle?: boolean;
};
export type Footprint = { radius: number; offsets: readonly number[]; yaw: number };
type Blocked = (x: number, z: number) => boolean;
const SKIN = .002;
const STEP = .12;
const CELL = 8;
const STRIDE = 65536; // plus large que le nombre de cellules par ligne dans le quartier

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const angleDelta = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const bodyTravel = ({ from, to, sweep, halfX, halfZ }: Body) => sweep
  ? Math.hypot(to.x - from.x, to.z - from.z) + Math.abs(angleDelta(from.yaw, to.yaw)) * Math.hypot(halfX, halfZ)
  : 0;

/** Profondeur et normale d'un disque contre un rectangle aux coins arrondis. */
export function overlap(point: Point2, radius: number, pose: Pose, body: Pick<Body, 'halfX' | 'halfZ' | 'radius'>) {
  const c = Math.cos(pose.yaw), s = Math.sin(pose.yaw);
  const dx = point.x - pose.x, dz = point.z - pose.z;
  const x = c * dx - s * dz, z = s * dx + c * dz;
  const edgeX = Math.abs(x) - body.halfX, edgeZ = Math.abs(z) - body.halfZ;
  const outX = Math.max(0, edgeX), outZ = Math.max(0, edgeZ);
  const outside = Math.hypot(outX, outZ);
  const depth = radius + body.radius - outside - Math.min(0, Math.max(edgeX, edgeZ));
  if (depth <= 0) return null;
  const nx = (x < 0 ? -1 : 1) * (outside ? outX / outside : Number(edgeX >= edgeZ));
  const nz = (z < 0 ? -1 : 1) * (outside ? outZ / outside : Number(edgeZ > edgeX));
  return { depth, x: c * nx + s * nz, z: -s * nx + c * nz };
}

function grid() {
  const cells = new Map<number, Body[]>();
  const pool: Body[][] = [];
  const cell = (value: number) => Math.floor(value / CELL);
  function visit(minX: number, minZ: number, maxX: number, maxZ: number, fn: (key: number) => void) {
    const right = cell(maxX), bottom = cell(maxZ);
    for (let z = cell(minZ); z <= bottom; z++) {
      for (let x = cell(minX); x <= right; x++) fn(z * STRIDE + x);
    }
  }
  return {
    clear() {
      for (const list of cells.values()) { list.length = 0; pool.push(list); }
      cells.clear();
    },
    insert(body: Body) {
      const bound = Math.hypot(body.halfX, body.halfZ) + body.radius;
      const { to } = body;
      const from = body.sweep ? body.from : to;
      visit(Math.min(from.x, to.x) - bound, Math.min(from.z, to.z) - bound,
        Math.max(from.x, to.x) + bound, Math.max(from.z, to.z) + bound, (key) => {
          let list = cells.get(key);
          if (!list) { list = pool.pop() ?? []; cells.set(key, list); }
          list.push(body);
        });
    },
    query(minX: number, minZ: number, maxX: number, maxZ: number, result: Set<Body>) {
      visit(minX, minZ, maxX, maxZ, (key) => {
        const list = cells.get(key);
        if (list) for (const body of list) result.add(body);
      });
    },
  };
}

export function createCollisionWorld(blocked: Blocked) {
  const fixed = grid(), moving = grid();
  let maxTravel = 0;
  function clearFixed(point: Point2, radius: number) {
    if (blocked(point.x, point.z)) return false;
    const bodies = new Set<Body>();
    fixed.query(point.x - radius, point.z - radius, point.x + radius, point.z + radius, bodies);
    for (const body of bodies) if (overlap(point, radius, body.to, body)) return false;
    return true;
  }

  function indexMoving(bodies: Iterable<Body>) {
    moving.clear();
    maxTravel = 0;
    for (const body of bodies) {
      moving.insert(body);
      maxTravel = Math.max(maxTravel, bodyTravel(body));
    }
  }

  function move(start: Point2, displacement: Point2, footprint: Footprint, releasePin = false, path?: Point2[]) {
    const { radius, offsets, yaw } = footprint;
    const s = Math.sin(yaw), c = Math.cos(yaw);
    const reach = radius + Math.max(...offsets.map(Math.abs));
    const distance = Math.hypot(displacement.x, displacement.z);
    const end = { x: start.x + displacement.x, z: start.z + displacement.z };
    const nearby = (minX: number, minZ: number, maxX: number, maxZ: number) => {
      const result = new Set<Body>();
      fixed.query(minX, minZ, maxX, maxZ, result);
      moving.query(minX, minZ, maxX, maxZ, result);
      return result;
    };
    const margin = reach + maxTravel + .25;
    const candidates = nearby(Math.min(start.x, end.x) - margin, Math.min(start.z, end.z) - margin,
      Math.max(start.x, end.x) + margin, Math.max(start.z, end.z) + margin);
    let localTravel = 0;
    for (const body of candidates) localTravel = Math.max(localTravel, bodyTravel(body));
    const samples = Math.max(1, Math.ceil((distance + localTravel) / STEP));
    const dx = displacement.x / samples, dz = displacement.z / samples;
    const at = (p: Point2, offset: number) => ({ x: p.x + s * offset, z: p.z + c * offset });
    const staticHit = (p: Point2) => offsets.some((offset) => {
      const center = at(p, offset);
      return blocked(center.x, center.z);
    });
    const contact = (p: Point2, body: Body, pose: Pose, padding = 0) => {
      let best: ReturnType<typeof overlap> = null;
      for (const offset of offsets) {
        const hit = overlap(at(p, offset), radius + padding, pose, body);
        if (hit && (!best || hit.depth > best.depth)) best = hit;
      }
      return best;
    };

    let p = { x: start.x, z: start.z }, travel = 0, impact = 0;
    if (path) { path.length = 0; path.push(p); }
    for (let i = 1; i <= samples; i++) {
      let next = { x: p.x + dx, z: p.z + dz };
      if (staticHit(next)) {
        const alongX = { x: next.x, z: p.z }, alongZ = { x: p.x, z: next.z };
        const first = Math.abs(dx) >= Math.abs(dz) ? alongX : alongZ;
        const second = first === alongX ? alongZ : alongX;
        next = !staticHit(first) ? first : !staticHit(second) ? second : p;
        impact = Math.max(impact, Math.hypot(dx - (next.x - p.x), dz - (next.z - p.z)) * samples);
      }
      const t = i / samples;
      // Quelques passes permettent de glisser dans un coin sans dépendre de l'ordre de rendu.
      for (let pass = 0; pass < 3; pass++) {
        let corrected = false;
        for (const body of candidates) {
          const { from, to } = body;
          const pose = body.sweep && t < 1 ? {
            x: lerp(from.x, to.x, t), z: lerp(from.z, to.z, t),
            yaw: from.yaw + angleDelta(from.yaw, to.yaw) * t,
          } : to;
          const hit = contact(next, body, pose);
          if (!hit) continue;
          const previous = contact(p, body, pose);
          if (previous && hit.depth < previous.depth - SKIN) continue; // une sortie reste possible
          const correction = hit.depth + SKIN;
          const slide = { x: next.x + hit.x * correction, z: next.z + hit.z * correction };
          impact = Math.max(impact, Math.max(0, -(dx * hit.x + dz * hit.z)) * samples);
          if (correction > .55 || staticHit(slide)) { next = p; break; }
          next = slide;
          corrected = true;
        }
        if (!corrected) break;
      }
      // Créditer au maximum le déplacement commandé, jamais une poussée à l'arrêt.
      if (distance) travel += Math.min(distance / samples,
        Math.max(0, ((next.x - p.x) * displacement.x + (next.z - p.z) * displacement.z) / distance));
      if (path && (next.x !== p.x || next.z !== p.z)) path.push(next);
      p = next;
    }

    const pinch: { body: Body; x: number; z: number }[] = [];
    if (distance && (travel < .015 || (impact && travel < distance * .25))) {
      for (const body of candidates) {
        if (!body.vehicle) continue;
        const hit = contact(p, body, body.to, .3);
        if (hit) pinch.push({ body, x: hit.x, z: hit.z });
      }
    }
    const pinning = pinch.filter((a) => pinch.some((b) => a.x * b.x + a.z * b.z < -.5));
    const pressed = impact || pinning.some(({ body, x, z }) =>
      displacement.x * x + displacement.z * z < 0 && contact(p, body, body.to, .035));
    const pinned = pinning.length >= 2 && !!pressed;
    let recovered = false;
    if ((releasePin && pinned) || staticHit(p) || [...candidates].some((body) => contact(p, body, body.to))) {
      // Un intervalle peut se refermer entre deux véhicules. Cherche un point libre
      // sur le même côté des murs, même sans commande du joueur.
      const search = 8;
      const local = [...nearby(p.x - search - reach, p.z - search - reach, p.x + search + reach, p.z + search + reach)];
      const fixedOnPath = new Set<Body>();
      fixed.query(p.x - search - reach, p.z - search - reach, p.x + search + reach, p.z + search + reach, fixedOnPath);
      const barriers = [...fixedOnPath].filter((body) =>
        !contact(p, body, body.to) && !(releasePin && pinning.some((side) => side.body === body)));
      const initiallyStatic = staticHit(p);
      const crossedWall = (end: Point2, length: number) => {
        let clear = !initiallyStatic;
        const count = Math.ceil(length / STEP);
        for (let i = 1; i <= count; i++) {
          const point = { x: lerp(p.x, end.x, i / count), z: lerp(p.z, end.z, i / count) };
          if (barriers.some((body) => contact(point, body, body.to))) return true;
          const hit = staticHit(point);
          if (hit && clear) return true;
          if (!hit) clear = true;
        }
        return false;
      };
      searchExit:
      for (let r = .2; r <= search + SKIN; r += .2) {
        for (let i = 0; i < 16; i++) {
          const angle = i * Math.PI / 8;
          const exit = { x: p.x + Math.cos(angle) * r, z: p.z + Math.sin(angle) * r };
          if (staticHit(exit) || local.some((body) => contact(exit, body, body.to))) continue;
          if (releasePin && pinning.some(({ body }) => contact(exit, body, body.to, .3))) continue;
          if (crossedWall(exit, r)) continue;
          p = exit;
          recovered = true;
          break searchExit;
        }
      }
    }
    if (recovered && path) path.length = 0;
    return { position: p, travel: recovered ? 0 : travel, impact, recovered, pinned, candidates: candidates.size };
  }
  return { add: fixed.insert, clearFixed, indexMoving, move };
}
