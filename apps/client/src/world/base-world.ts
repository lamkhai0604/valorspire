import { BUILDINGS, EDGES, NODES, type Building, type NodeId } from "./base-map.ts";
import type { Facing } from "./facing.ts";
import { insidePolygon, type Point } from "./geometry.ts";
import { HEROES, type HeroArt, type HeroId } from "./heroes.ts";
import { findPath, snapToPath, trimPath, type WalkGraph } from "./walk-graph.ts";
import { Walker } from "./walker.ts";

const GRAPH: WalkGraph = { nodes: NODES, edges: EDGES };
const SQUAD_SIZE = 4;
/** Room a standing hero needs. Taller than wide, because a hero right below another one would cover it. */
export const PERSONAL_SPACE = { across: 55, down: 78 } as const;
const tooClose = (a: Point, b: Point): boolean => Math.hypot((a.x - b.x) / PERSONAL_SPACE.across, (a.y - b.y) / PERSONAL_SPACE.down) < 1;
/** A hero's clickable body around the feet, in map pixels. */
const HERO_BODY = { halfWidth: 25, height: 84, below: 7 };

export interface HeroState {
  art: HeroArt;
  walker: Walker;
  /** Seconds until this hero strolls on its own. */
  restLeft: number;
  /** At the Infirmary, so not on the square. */
  away: boolean;
}

export type Pick = { type: "hero"; hero: HeroState } | { type: "building"; building: Building } | { type: "ground"; point: Point };

/**
 * Everything that happens on the base screen, without rendering. The chosen
 * hero walks where the player clicks; the others stroll between landmarks.
 */
export class BaseWorld {
  heroes: HeroState[];
  selected: HeroId = "kaelen";
  private readonly random: () => number;
  private readonly strolling: boolean;

  constructor(opts: { random?: () => number; strolling?: boolean } = {}) {
    this.random = opts.random ?? Math.random;
    this.strolling = opts.strolling ?? true;
    this.heroes = HEROES.slice(0, SQUAD_SIZE).map((art, i) => ({ art, walker: new Walker(snapToPath(GRAPH, art.start).point, art.startFacing), restLeft: 3 + i * 2, away: false }));
  }

  /** Only the main squad is outside; everyone else is at home in the Heroes house. A newcomer appears where the hero it replaced stood. */
  setSquad(ids: readonly HeroId[]): void {
    const free = this.heroes.filter((h) => !ids.includes(h.art.id));
    this.heroes = ids.map((id) => {
      const here = this.heroes.find((h) => h.art.id === id);
      if (here) return here;
      const spot = free.shift()!.walker;
      return { art: HEROES.find((h) => h.id === id)!, walker: new Walker(spot.position, spot.facing), restLeft: 3 + this.random() * 5, away: false };
    });
    if (!ids.includes(this.selected)) this.selected = ids[0]!;
  }

  /** Heroes who fell are inside the Infirmary. They come back out at its door. */
  setAway(ids: ReadonlySet<HeroId>): void {
    for (const hero of this.heroes) {
      const away = ids.has(hero.art.id);
      if (away && !hero.away) hero.walker = new Walker(NODES.infirmary_foot, "S");
      hero.away = away;
    }
    if (this.selectedHero.away) this.selected = (this.heroes.find((h) => !h.away) ?? this.heroes[0]!).art.id;
  }

  get selectedHero(): HeroState {
    return this.heroes.find((h) => h.art.id === this.selected)!;
  }

  pick(p: Point): Pick {
    const hero = this.heroes
      .filter((h) => !h.away)
      .sort((a, b) => b.walker.position.y - a.walker.position.y)
      .find(({ walker: { position: f } }) => Math.abs(p.x - f.x) <= HERO_BODY.halfWidth && p.y >= f.y - HERO_BODY.height && p.y <= f.y + HERO_BODY.below);
    if (hero) return { type: "hero", hero };
    const building = BUILDINGS.find((b) => insidePolygon(p, b.outline));
    if (building) return { type: "building", building };
    return { type: "ground", point: p };
  }

  /**
   * Sends a hero towards `target`. The chosen hero always gets the spot and the
   * others make room; anyone else stops short of an occupied one.
   */
  send(hero: HeroState, target: Point, arrivalFacing: Facing | null = null): void {
    const from = hero.walker.position;
    let path = findPath(GRAPH, from, target);
    if (hero.art.id === this.selected) {
      hero.walker.follow(path, arrivalFacing);
      this.makeRoom(hero);
      return;
    }
    const others = this.heroes.filter((h) => h !== hero && !h.away).map((h) => h.walker.destination);
    const crowded = (at: Point) => others.some((o) => tooClose(o, at));
    while (path.length > 0 && crowded(path[path.length - 1]!)) path = trimPath(from, path, 10);
    hero.walker.follow(path, arrivalFacing);
  }

  /** Anyone standing at, or heading to, the chosen hero's destination walks to a free landmark instead. */
  private makeRoom(hero: HeroState): void {
    for (const other of this.heroes) {
      if (other === hero || other.away || !tooClose(other.walker.destination, hero.walker.destination)) continue;
      const taken = this.heroes.filter((h) => h !== other).map((h) => h.walker.destination);
      const free = Object.values(NODES).filter((n) => !taken.some((t) => tooClose(t, n)));
      const next = free[Math.floor(this.random() * free.length)];
      if (next) other.walker.follow(findPath(GRAPH, other.walker.position, next));
    }
  }

  sendToBuilding(hero: HeroState, building: Building): void {
    this.send(hero, NODES[building.stand], building.face);
  }

  update(seconds: number): void {
    for (const hero of this.heroes) {
      hero.walker.update(seconds);
      if (hero.away || !this.strolling || hero.art.id === this.selected || hero.walker.walking) continue;
      hero.restLeft -= seconds;
      if (hero.restLeft > 0) continue;
      hero.restLeft = 4 + this.random() * 6;
      const ids = Object.keys(NODES) as NodeId[];
      this.send(hero, NODES[ids[Math.floor(this.random() * ids.length)]!]);
    }
  }
}
