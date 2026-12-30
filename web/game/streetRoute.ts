import type { Point2 } from './movement.ts';

type Road = { width: number; coords: [number, number][]; oneway?: string | null };
type Edge = { to: number; metres: number };
type Sample = Point2 & { direction?: Point2 };
type Node = Sample & { incoming: Edge[]; outgoing: Edge[] };
const distance = (a: Point2, b: Point2) => Math.hypot(b.x - a.x, b.z - a.z);
const CELL = 4;
const key = (x: number, z: number) => `${x}:${z}`;
const cell = (n: number) => Math.floor(n / CELL);

/** Road samples and swept clearance, including the connectors at junctions. */
export function streetRoutes(roads: Road[], stops: Sample[], clear: (p: Point2) => boolean, entrance?: Point2) {
  const nodes: Node[] = [];
  const bins = new Map<string, number[]>();
  function nearby(p: Point2, radius: number) {
    const matches: number[] = [];
    for (let x = cell(p.x - radius); x <= cell(p.x + radius); x++) {
      for (let z = cell(p.z - radius); z <= cell(p.z + radius); z++) {
        for (const id of bins.get(key(x, z)) ?? []) {
          if (distance(p, nodes[id]) <= radius) matches.push(id);
        }
      }
    }
    return matches;
  }
  function line(a: Point2, b: Point2) {
    const steps = Math.ceil(distance(a, b) / .45);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (!clear({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t })) return false;
    }
    return true;
  }
  function forward(from: Sample, to: Sample) {
    const x = to.x - from.x, z = to.z - from.z;
    return [from.direction, to.direction].every((axis) => !axis || x * axis.x + z * axis.z >= -.25);
  }
  function add(p: Sample, radius: number) {
    if (!clear(p)) return -1;
    const id = nodes.length;
    const incoming: Edge[] = [], outgoing: Edge[] = [];
    for (const other of nearby(p, radius)) {
      const node = nodes[other];
      if (!line(p, node)) continue;
      const metres = Math.max(.01, distance(p, node));
      if (forward(p, node)) { outgoing.push({ to: other, metres }); node.incoming.push({ to: id, metres }); }
      if (forward(node, p)) { incoming.push({ to: other, metres }); node.outgoing.push({ to: id, metres }); }
    }
    nodes.push({ ...p, incoming, outgoing });
    const bin = key(cell(p.x), cell(p.z));
    if (!bins.has(bin)) bins.set(bin, []);
    bins.get(bin)!.push(id);
    return id;
  }
  for (const road of roads) {
    for (let i = 1; i < road.coords.length; i++) {
      const [x, y] = road.coords[i - 1], [xx, yy] = road.coords[i];
      const length = Math.hypot(xx - x, yy - y);
      if (!length) continue;
      const count = Math.ceil(length / 2.5);
      const dir = road.oneway === 'yes' ? 1 : road.oneway === '-1' ? -1 : 0;
      const direction = dir ? { x: (xx - x) / length * dir, z: (y - yy) / length * dir } : undefined;
      const side = Math.min(1.7, Math.max(0, road.width / 2 - 1));
      for (let j = 0; j <= count; j++) {
        for (const offset of side > .8 ? [0, -side, side] : [0]) {
          const p = { x: x + (xx - x) * j / count + (yy - y) / length * offset,
            z: -y - (yy - y) * j / count + (xx - x) / length * offset, direction };
          if (Math.hypot(p.x, p.z) < 225) add(p, 3.4);
        }
      }
    }
  }
  const ends = stops.map((p) => add(p, 3.4));
  if (entrance) ends.push(add(entrance, 8));

  // Shortest distances to an arrival, reused until the next destination.
  function field(stop: number, reverse: boolean) {
    const first = ends[stop] ?? -1;
    const metres = new Float64Array(nodes.length).fill(Infinity);
    const next = new Int32Array(nodes.length).fill(-1);
    if (first < 0) return { metres: () => Infinity, guide: () => null };
    const pending = [first];
    const queued = new Uint8Array(nodes.length);
    metres[first] = 0;
    for (let i = 0; i < pending.length; i++) {
      const id = pending[i];
      queued[id] = 0;
      for (const e of reverse ? nodes[id].incoming : nodes[id].outgoing) {
        const d = metres[id] + e.metres;
        if (d >= metres[e.to] - .0001) continue;
        metres[e.to] = d;
        next[e.to] = id;
        if (!queued[e.to]) { queued[e.to] = 1; pending.push(e.to); }
      }
    }
    return {
      metres: (from: number) => metres[ends[from]] ?? Infinity,
      guide(p: Point2): Point2 | null {
        if (distance(p, nodes[first]) < 4.5 && line(p, nodes[first])) return nodes[first];
        let best = -1, cost = Infinity;
        for (const id of nearby(p, 9)) {
          const score = metres[id] + distance(p, nodes[id]) * 2;
          if (score < cost && line(p, nodes[id])) { best = id; cost = score; }
        }
        if (best < 0) return null;
        // Look ahead on this same clear piece of street, stopping at a bend.
        for (let i = 0; i < 10 && next[best] >= 0; i++) {
          const candidate = next[best];
          if (distance(p, nodes[candidate]) > 9 || !line(p, nodes[candidate])) break;
          best = candidate;
        }
        return nodes[best];
      },
    };
  }
  return {
    toward: (stop: number) => field(stop, true),
    from: (stop: number) => field(stop, false),
  };
}
