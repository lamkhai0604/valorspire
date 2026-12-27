import { describe, expect, it } from "vitest";
import { BUILDINGS, EDGES, MAP_SIZE, NODES } from "../src/world/base-map.ts";
import { BaseWorld, PERSONAL_SPACE } from "../src/world/base-world.ts";
import { Camera, MAX_ZOOM } from "../src/world/camera.ts";
import { FACINGS, facingFor, turnTowards } from "../src/world/facing.ts";
import { distance, insidePolygon, type Point } from "../src/world/geometry.ts";
import { BUILDING_TEXT, STRINGS } from "../src/ui/strings.ts";
import { HEROES, WALK_CYCLE, WALK_FRAMES, walkFrame } from "../src/world/heroes.ts";
import { findPath, snapToPath, trimPath } from "../src/world/walk-graph.ts";
import { VERTICAL_FORESHORTENING, WALK_SPEED, Walker } from "../src/world/walker.ts";

const graph = { nodes: NODES, edges: EDGES };
const run = (world: BaseWorld, seconds: number) => {
  for (let t = 0; t < seconds; t += 1 / 30) world.update(1 / 30);
};

const expectRoom = (world: BaseWorld) => {
  const at = world.heroes.map((h) => h.walker.position);
  for (let i = 0; i < at.length; i++) {
    for (let j = i + 1; j < at.length; j++) {
      const gap = Math.hypot((at[i]!.x - at[j]!.x) / PERSONAL_SPACE.across, (at[i]!.y - at[j]!.y) / PERSONAL_SPACE.down);
      expect(gap).toBeGreaterThanOrEqual(0.999);
    }
  }
};

describe("base layout", () => {
  it("every landmark can be reached from every other", () => {
    for (const a of Object.values(NODES)) for (const b of Object.values(NODES)) if (a !== b) expect(findPath(graph, a, b).at(-1)).toEqual(b);
  });

  it("no walk path crosses a building", () => {
    for (const [a, b] of EDGES) {
      for (let t = 0; t <= 1; t += 0.02) {
        const p = { x: NODES[a].x + (NODES[b].x - NODES[a].x) * t, y: NODES[a].y + (NODES[b].y - NODES[a].y) * t };
        for (const building of BUILDINGS) expect(insidePolygon(p, building.outline), `${a}-${b} in ${building.id}`).toBe(false);
      }
    }
  });
});

describe("paths", () => {
  it("snaps a click on the grass to the nearest path", () => {
    const { point } = snapToPath(graph, { x: 1000, y: 900 });
    expect(point).toEqual(NODES.south_stairs);
  });

  it("walks straight along one edge without a detour through its ends", () => {
    const at = (t: number): Point => ({ x: 810 + 22 * t, y: 490 - 172 * t });
    const path = findPath(graph, at(0.25), at(0.75));
    expect(path).toHaveLength(1);
    expect(distance(path[0]!, at(0.75))).toBeLessThan(0.01);
  });

  it("takes the route through the plaza between two arms, without doubling back", () => {
    expect(findPath(graph, NODES.tower_foot, NODES.hall_foot)).toEqual([NODES.plaza, NODES.hall_foot]);
  });

  it("returns nothing when already there", () => {
    expect(findPath(graph, NODES.plaza, NODES.plaza)).toEqual([]);
  });

  it("trims across corners and to nothing", () => {
    const from = { x: 0, y: 0 };
    const path = [{ x: 10, y: 0 }, { x: 10, y: 10 }];
    expect(trimPath(from, path, 5)).toEqual([{ x: 10, y: 0 }, { x: 10, y: 5 }]);
    expect(trimPath(from, path, 14)).toEqual([{ x: 6, y: 0 }]);
    expect(trimPath(from, path, 20)).toEqual([]);
  });
});

describe("facing", () => {
  it("maps the eight screen directions in sheet order", () => {
    const steps: Array<[number, number]> = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];
    expect(steps.map(([x, y]) => facingFor(x, y, "N"))).toEqual([...FACINGS]);
  });

  it("turns the short way round, one notch at a time", () => {
    expect(turnTowards("N", "W")).toBe("NW");
    expect(turnTowards("NW", "NE")).toBe("N");
    expect(turnTowards("E", "E")).toBe("E");
    for (const from of FACINGS) {
      for (const to of FACINGS) {
        let at = from;
        for (let i = 0; i < 4; i++) at = turnTowards(at, to);
        expect(at).toBe(to);
      }
    }
  });

  it("keeps the last facing when standing still", () => {
    expect(facingFor(0, 0, "SW")).toBe("SW");
  });
});

describe("walker", () => {
  it("covers the same ground whatever the frame rate", () => {
    const go = (step: number) => {
      const w = new Walker({ x: 0, y: 0 }, "S");
      w.follow([{ x: 100, y: 0 }, { x: 100, y: 200 }]);
      for (let i = 0; i < Math.round(2 / step); i++) w.update(step);
      return w.position;
    };
    expect(distance(go(1 / 30), go(1 / 120))).toBeLessThan(0.01);
  });

  it("moves slower up and down the screen than across it, and stops exactly at the end", () => {
    const across = new Walker({ x: 0, y: 0 }, "S");
    across.follow([{ x: 500, y: 0 }]);
    across.update(1);
    expect(across.position.x).toBeCloseTo(WALK_SPEED);
    const down = new Walker({ x: 0, y: 0 }, "N");
    down.follow([{ x: 0, y: 500 }]);
    down.update(1);
    expect(down.position.y).toBeCloseTo(WALK_SPEED * VERTICAL_FORESHORTENING);
    expect(down.facing).toBe("S");
    down.update(60);
    expect([down.position, down.walking]).toEqual([{ x: 0, y: 500 }, false]);
  });
});

describe("walk cycle", () => {
  it("plays every frame in order once per cycle and then repeats", () => {
    const step = WALK_CYCLE / WALK_FRAMES;
    const seen = Array.from({ length: WALK_FRAMES * 2 }, (_, i) => walkFrame((i + 0.5) * step));
    expect(seen).toEqual(seen.map((_, i) => i % WALK_FRAMES));
  });
});

describe("text", () => {
  it("is in English: no Vietnamese letters", () => {
    expect(JSON.stringify([STRINGS, BUILDING_TEXT])).not.toMatch(/[\u00C0-\u01B0\u1EA0-\u1EF9]/);
  });
});

describe("base world", () => {
  it("tells heroes, buildings and ground apart, with heroes in front", () => {
    const world = new BaseWorld({ strolling: false });
    const kaelen = world.heroes[0]!.walker.position;
    const onHero = world.pick({ x: kaelen.x, y: kaelen.y - 50 });
    expect(onHero.type === "hero" && onHero.hero.art.id).toBe("kaelen");
    const onHall = world.pick({ x: 1270, y: 380 });
    expect(onHall.type === "building" && onHall.building.id).toBe("great_hall");
    expect(world.pick({ x: 1000, y: 640 }).type).toBe("ground");
  });

  it.each(BUILDINGS.map((b) => [b.id, b] as const))("the chosen hero gets the spot at %s, faces it, and nobody stands over anyone", (_id, building) => {
    // Every choice the others can make when they step aside, for each hero the player may have chosen.
    for (const art of HEROES.slice(0, 4)) {
      for (let r = 0; r < 1; r += 0.05) {
        const world = new BaseWorld({ strolling: false, random: () => r });
        world.selected = art.id;
        world.sendToBuilding(world.selectedHero, building);
        run(world, 40);
        expect(world.selectedHero.walker.position).toEqual(NODES[building.stand]);
        expect(world.selectedHero.walker.facing).toBe(building.face);
        expectRoom(world);
      }
    }
  });

  it("heroes sent to the same spot stop apart from each other", () => {
    const world = new BaseWorld({ strolling: false });
    for (const h of world.heroes) world.send(h, NODES.south_path);
    run(world, 40);
    expectRoom(world);
  });

  it("only heroes that are not chosen stroll, and they stay on the paths", () => {
    let n = 0;
    const world = new BaseWorld({ random: () => ((n = (n * 16807 + 11) % 2147483647), n / 2147483647) });
    const start = { ...world.selectedHero.walker.position };
    let strolled = false;
    for (let i = 0; i < 1800; i++) {
      world.update(1 / 30);
      for (const h of world.heroes) expect(distance(snapToPath(graph, h.walker.position).point, h.walker.position)).toBeLessThan(0.01);
      strolled ||= world.heroes.slice(1).some((h) => h.walker.walking);
    }
    expect(strolled).toBe(true);
    expect(world.selectedHero.walker.position).toEqual(start);
  });
});

describe("camera", () => {
  const corners = (c: Camera, w: number, h: number) => [c.toMap({ x: 0, y: 0 }), c.toMap({ x: w, y: h })] as const;

  it.each([[1920, 1080], [390, 844], [2560, 1080], [1024, 768]])("never shows past the map edge at %ix%i", (width, height) => {
    const camera = new Camera(MAP_SIZE, { width, height }, NODES.plaza);
    for (const [dx, dy, z] of [[9999, 9999, 1], [-9999, -9999, 1.7], [500, -9999, 0.1], [-9999, 9999, 99]] as const) {
      camera.panBy(dx, dy);
      camera.zoomBy(z, { x: 10, y: 10 });
      const [a, b] = corners(camera, width, height);
      expect(Math.min(a.x, a.y)).toBeGreaterThanOrEqual(-0.001);
      expect(b.x).toBeLessThanOrEqual(MAP_SIZE.width + 0.001);
      expect(b.y).toBeLessThanOrEqual(MAP_SIZE.height + 0.001);
    }
  });

  it("glides to a followed point and still respects the map edge", () => {
    const camera = new Camera(MAP_SIZE, { width: 390, height: 844 }, NODES.plaza);
    for (let i = 0; i < 300; i++) camera.follow(NODES.hall_foot, 1 / 60);
    expect(camera.toScreen(NODES.hall_foot).x).toBeCloseTo(195, 0);
    for (let i = 0; i < 300; i++) camera.follow({ x: 0, y: 0 }, 1 / 60);
    expect(camera.toMap({ x: 0, y: 0 }).x).toBeCloseTo(0);
  });

  it("zooms around the pointer and stops at the limit", () => {
    const camera = new Camera(MAP_SIZE, { width: 1672, height: 941 }, { x: 836, y: 470 });
    const at = { x: 900, y: 500 };
    const before = camera.toMap(at);
    camera.zoomBy(2, at);
    expect(distance(camera.toMap(at), before)).toBeLessThan(0.01);
    camera.zoomBy(100, at);
    expect(camera.scale).toBeCloseTo(MAX_ZOOM);
    expect(distance(camera.toScreen(camera.toMap(at)), at)).toBeLessThan(0.01);
  });

  it("shows the main squad, and a newcomer takes the place of the hero it replaced", () => {
    const world = new BaseWorld({ strolling: false });
    const kaelen = world.heroes[0]!.walker.position;
    world.setSquad(["garrick", "elyra", "mira", "corin"]);
    expect(world.heroes.map((h) => h.art.id)).toEqual(["garrick", "elyra", "mira", "corin"]);
    expect(world.heroes[0]!.walker.position).toEqual(kaelen);
    expect(world.selected).toBe("garrick");
  });
});
