import { closestOnSegment, distance, type Point } from "./geometry.ts";

export interface WalkGraph {
  nodes: Readonly<Record<string, Point>>;
  edges: ReadonlyArray<readonly [string, string]>;
}

export interface Anchor {
  point: Point;
  edge: readonly [string, string];
}

/** Nearest point to `p` that lies on a path. */
export function snapToPath(graph: WalkGraph, p: Point): Anchor {
  let best: Anchor | undefined;
  let bestDistance = Infinity;
  for (const edge of graph.edges) {
    const point = closestOnSegment(p, graph.nodes[edge[0]]!, graph.nodes[edge[1]]!);
    const d = distance(p, point);
    if (d < bestDistance) {
      bestDistance = d;
      best = { point, edge };
    }
  }
  if (!best) throw new Error("walk graph has no edges");
  return best;
}

/**
 * Shortest walk along the paths, as the points to visit after `from`.
 * Both ends are snapped to the network first. Empty when already there.
 */
export function findPath(graph: WalkGraph, from: Point, to: Point): Point[] {
  const start = snapToPath(graph, from);
  const goal = snapToPath(graph, to);
  if (distance(start.point, goal.point) < 0.5) return [];

  const START = "\0start";
  const GOAL = "\0goal";
  const nodes: Record<string, Point> = { ...graph.nodes, [START]: start.point, [GOAL]: goal.point };
  const links = new Map<string, string[]>();
  const link = (a: string, b: string) => {
    links.set(a, [...(links.get(a) ?? []), b]);
    links.set(b, [...(links.get(b) ?? []), a]);
  };
  for (const [a, b] of graph.edges) link(a, b);
  for (const end of start.edge) link(START, end);
  for (const end of goal.edge) link(GOAL, end);
  if (start.edge[0] === goal.edge[0] && start.edge[1] === goal.edge[1]) link(START, GOAL);

  // Dijkstra. The network has a dozen nodes, so a linear scan is enough.
  const cost = new Map<string, number>([[START, 0]]);
  const previous = new Map<string, string>();
  const open = new Set<string>([START]);
  while (open.size > 0) {
    const current = [...open].reduce((a, b) => (cost.get(b)! < cost.get(a)! ? b : a));
    if (current === GOAL) break;
    open.delete(current);
    for (const next of links.get(current) ?? []) {
      const c = cost.get(current)! + distance(nodes[current]!, nodes[next]!);
      if (c < (cost.get(next) ?? Infinity)) {
        cost.set(next, c);
        previous.set(next, current);
        open.add(next);
      }
    }
  }
  if (!previous.has(GOAL)) return [];

  const path: Point[] = [];
  for (let id = GOAL; id !== START; id = previous.get(id)!) path.unshift({ ...nodes[id]! });
  return path.filter((p, i) => distance(p, i === 0 ? start.point : path[i - 1]!) > 0.01);
}

/** Shortens a walk by `amount` pixels from its end, so a hero can stop short of an occupied spot. */
export function trimPath(from: Point, path: readonly Point[], amount: number): Point[] {
  const points = [from, ...path];
  let left = amount;
  while (points.length > 1) {
    const end = points[points.length - 1]!;
    const before = points[points.length - 2]!;
    const d = distance(before, end);
    if (d > left) {
      const t = (d - left) / d;
      points[points.length - 1] = { x: before.x + (end.x - before.x) * t, y: before.y + (end.y - before.y) * t };
      return points.slice(1);
    }
    left -= d;
    points.pop();
  }
  return [];
}
