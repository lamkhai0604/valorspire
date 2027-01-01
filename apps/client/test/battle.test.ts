import { describe, expect, it } from "vitest";
import { fightFloor, levelledUnits, PLAYABLE_FLOORS } from "../src/battle/setup.ts";
import { levelBanner, listNames, rewardTiles } from "../src/ui/gains.ts";
import { ARENA_SIZE, fightPose, fitArena, homeOf, PLAY_AREA, postOf } from "../src/battle/stage.ts";
import { bannerAt, isCloseMove, Timeline } from "../src/battle/timeline.ts";

const SEEDS = Array.from({ length: 40 }, (_, i) => i * 7919);
const BOTH = SEEDS.flatMap((seed) => PLAYABLE_FLOORS.map((floor) => [seed, floor] as const));
/** Every other seed brings the two heroes who join later. */
const NEWCOMERS = ["H08", "H05", "H04", "H03"].map((templateId, slot) => ({ templateId, slot, level: 2, stars: 1 }));
const replay = (seed: number, floor = 1) => {
  const battle = fightFloor(floor, seed, seed % 2 ? NEWCOMERS : undefined);
  return { ...battle, timeline: new Timeline(battle.result, battle.units) };
};

describe("battle replay", () => {
  it("ends with exactly the health and deaths the simulator reported", () => {
    for (const [seed, floor] of BOTH) {
      const { result, timeline } = replay(seed, floor);
      for (const ally of result.allies) expect(timeline.hpAt(ally.uid, timeline.duration)).toBe(ally.hp);
      const fallen = result.log.flatMap((e) => (e.type === "death" ? [e.unit] : []));
      expect([...timeline.deaths.keys()]).toEqual(fallen);
      for (const uid of fallen) expect(timeline.hpAt(uid, timeline.duration)).toBe(0);
    }
  });

  it("starts every unit at the full health the simulator used", () => {
    const { result, units } = replay(1);
    for (const ally of result.allies) expect(units.find((u) => u.uid === ally.uid)!.maxHp).toBe(ally.maxHp);
    for (const enemy of units.filter((u) => u.side === "enemy")) {
      const first = result.log.find((e) => (e.type === "attack" || e.type === "skill") && e.dst === enemy.uid);
      expect((first?.type === "attack" || first?.type === "skill") && first.hp + first.value).toBe(enemy.maxHp);
    }
  });

  it("lands every blow on its log tick, and health does not move before it", () => {
    const { result, timeline } = replay(3);
    // Heroes announce every action with a cast; a monster's blow is its own action.
    const actions = result.log.filter((e) => e.type === "cast" || (e.type === "attack" && e.src.startsWith("E")));
    expect(timeline.cues.map((c) => c.impact)).toEqual(actions.map((e) => e.t / 10));
    const first = timeline.hits[0]!;
    expect(timeline.hpAt(first.target, first.at - 0.001)).toBeGreaterThan(timeline.hpAt(first.target, first.at));
  });

  it("gives each unit one action at a time, starting after the fight begins", () => {
    for (const [seed, floor] of BOTH) {
      const { timeline, units } = replay(seed, floor);
      for (const { uid } of units) {
        const mine = timeline.cues.filter((c) => c.unit === uid);
        for (const [i, cue] of mine.entries()) {
          expect(cue.start).toBeGreaterThanOrEqual(i === 0 ? 0 : mine[i - 1]!.end - 1e-9);
          expect(cue.start < cue.release && cue.release <= cue.impact && cue.impact < cue.end).toBe(true);
        }
      }
    }
  });

  it("follows energy, shields and effects as the log gives them", () => {
    for (const [seed, floor] of BOTH) {
      const { result, timeline } = replay(seed, floor);
      for (const e of result.log) {
        const at = e.t / 10;
        if (e.type === "cast") expect(timeline.energyAt(e.src, at)).toBe(e.energy);
        if (e.type === "status" && !timeline.deaths.has(e.dst)) expect(timeline.statusAt(e.dst, e.status, at + 0.001)?.src).toBe(e.src);
        if (e.type === "status") expect(timeline.statusAt(e.dst, e.status, e.until / 10)).toBeNull();
        if (e.type === "shield") expect(timeline.shieldAt(e.dst, e.until / 10 + 60)).toBeNull();
      }
      // A shield never holds more than was given and not yet absorbed.
      for (const { uid } of result.allies) {
        const given = timeline.hits.filter((h) => h.target === uid && h.kind === "shield").reduce((s, h) => s + h.value, 0);
        const taken = timeline.hits.filter((h) => h.target === uid && h.kind === "block").reduce((s, h) => s + h.value, 0);
        expect(taken).toBeLessThanOrEqual(given);
        expect(timeline.shieldAt(uid, timeline.duration)?.value ?? 0).toBeLessThanOrEqual(given - taken);
      }
    }
  });

  it("announces every ultimate before it lands", () => {
    const { timeline } = replay(3, 2);
    const ultimates = timeline.cues.filter((c) => c.move === "ultimate" && c.impact < (timeline.deaths.get(c.unit) ?? Infinity));
    expect(ultimates.length).toBeGreaterThan(0);
    for (const cue of ultimates) expect(bannerAt(timeline, cue.impact - 0.01)).not.toBeNull();
    expect(bannerAt(timeline, 0)).toBeNull();
  });

  it("shows floors 1 to 6 and refuses floors that have no art yet", () => {
    expect(PLAYABLE_FLOORS).toEqual([1, 2, 3, 4, 5, 6]);
    expect(() => fightFloor(7, 1)).toThrow(/cannot be shown/);
  });
});

describe("battle staging", () => {
  it("keeps every pose finite, inside the arena and free of jumps, at any moment", () => {
    for (const [seed, floor] of BOTH.slice(0, 16)) {
      const { timeline, units } = replay(seed, floor);
      const posts = (uid: string) => postOf(units.find((u) => u.uid === uid)!);
      for (const unit of units) {
        let before: { x: number; y: number } | null = unit.from ?? homeOf(unit);
        for (let t = 0; t <= timeline.duration + 1; t += 1 / 120) {
          const pose = fightPose(unit, timeline, posts, t, t);
          // A later wave or a guest is not there yet, and comes on from the edge of the field.
          if (!pose && t < timeline.arrivalOf(unit.uid)) {
            before = null;
            continue;
          }
          if (!pose) {
            expect(timeline.deaths.get(unit.uid)).toBeLessThan(t);
            break;
          }
          before ??= pose;
          // Asserting only on a problem keeps this fast: it looks at hundreds of thousands of poses.
          const finite = Object.values(pose).every((v) => typeof v !== "number" || Number.isFinite(v));
          const inside = pose.x > 0 && pose.x < ARENA_SIZE.width;
          // A dash covers ground quickly, but a unit must never teleport.
          const step = Math.hypot(pose.x - before.x, pose.y - before.y);
          if (!finite || !inside || !(step < 35)) expect.fail(`seed ${seed}, floor ${floor}: ${unit.uid} at ${t.toFixed(3)} s, step ${step.toFixed(1)}, ${JSON.stringify(pose)}`);
          before = pose;
        }
      }
    }
  });

  it("puts a striking unit next to its target when the blow lands", () => {
    const { timeline, units } = replay(5, 2);
    const posts = (uid: string) => postOf(units.find((u) => u.uid === uid)!);
    for (const cue of timeline.cues.filter((c) => (c.move === "strike" && units.find((u) => u.uid === c.unit)!.melee) || (isCloseMove(c)))) {
      if (cue.impact >= (timeline.deaths.get(cue.unit) ?? Infinity)) continue;
      const pose = fightPose(units.find((u) => u.uid === cue.unit)!, timeline, posts, cue.impact, 0)!;
      expect(Math.abs(pose.x - posts(cue.target).x)).toBeLessThan(125);
    }
  });

  it.each([[1920, 1080], [390, 844], [844, 390], [1024, 768], [2560, 1080]])("shows the whole play area at %ix%i with no gap at the sides", (width, height) => {
    const { scale, x } = fitArena({ width, height });
    expect(PLAY_AREA.left * scale + x).toBeGreaterThanOrEqual(-0.5);
    expect(PLAY_AREA.right * scale + x).toBeLessThanOrEqual(width + 0.5);
    expect(x).toBeLessThanOrEqual(0);
    expect(x + ARENA_SIZE.width * scale).toBeGreaterThanOrEqual(width - 0.5);
  });
});

describe("floors 4 and 5", () => {
  it("floor 5 brings its later waves and the guest on at the times of the log", () => {
    const battle = fightFloor(5, 3, undefined, undefined, true);
    const timeline = new Timeline(battle.result, battle.units);
    const guest = battle.units.find((u) => u.uid === "H")!;
    expect(guest).toMatchObject({ guest: true, side: "ally", look: { type: "hero", hero: "rhea" }, level: 4 });
    // Rhea comes with the second wave out of the rift.
    expect(timeline.arrivalOf("H")).toBe(timeline.waves[1]);
    expect(timeline.arrivalOf("A0")).toBe(0);
    expect(timeline.arrivalOf("E0-0")).toBe(0);
    expect(timeline.waves[0]).toBe(0);
    for (const [i, at] of timeline.waves.entries()) for (const unit of battle.units.filter((u) => u.uid.startsWith(`E${i}-`))) expect(timeline.arrivalOf(unit.uid)).toBe(at);
    const posts = (uid: string) => postOf(battle.units.find((u) => u.uid === uid)!);
    expect(fightPose(guest, timeline, posts, timeline.waves[1]! - 0.1, 0)).toBeNull();
    expect(fightPose(guest, timeline, posts, timeline.waves[1]! + 0.5, 0)).not.toBeNull();
    // Everything on floor 5 steps out of the rift, the first wave included.
    const first = battle.units.find((u) => u.uid === "E0-0")!;
    expect(fightPose(first, timeline, posts, 0, 0)).toMatchObject(first.from!);
  });

  it("has no guest on floor 5 unless asked, and none on floor 4", () => {
    expect(fightFloor(5, 3).units.some((u) => u.guest)).toBe(false);
    expect(fightFloor(4, 3, undefined, undefined, true).units.some((u) => u.guest)).toBe(false);
  });

  it("the Goblin Shaman's heal is its own action, aimed at a goblin", () => {
    const battle = fightFloor(4, 1, NEWCOMERS.map((m) => ({ ...m, level: 2 })));
    const timeline = new Timeline(battle.result, battle.units);
    const heals = timeline.cues.filter((c) => c.skill === "M06-S");
    expect(heals.length).toBeGreaterThan(0);
    for (const cue of heals) expect(cue.targets.every((uid) => uid.startsWith("E"))).toBe(true);
  });
});

describe("level-up burst", () => {
  it("marks only squad heroes whose level went up, never the guest", () => {
    const battle = fightFloor(5, 1, undefined, undefined, true);
    const gain = (templateId: string, from: number, to: number) => ({ templateId, before: { level: from }, after: { level: to } });
    const uids = levelledUnits(battle.units, [gain("H01", 1, 2), gain("H02", 3, 3), gain("H05", 4, 5)]);
    const kaelen = battle.units.find((u) => u.look.type === "hero" && u.look.hero === "kaelen")!;
    expect(uids).toEqual([kaelen.uid]);
  });
});

describe("a big wave crowds the front", () => {
  it("every melee monster on floor 5 fights from near the front line, not far behind it", () => {
    const battle = fightFloor(5, 1);
    const melee = battle.units.filter((u) => u.side === "enemy" && u.melee);
    const front = Math.min(...melee.map((u) => postOf(u).x));
    for (const u of melee) expect(postOf(u).x - front).toBeLessThanOrEqual(135);
    // The squad keeps its formation's depth.
    const kaelen = battle.units.find((u) => u.uid === "A0")!;
    expect(postOf(kaelen).x).toBe(745);
  });
});

describe("result after a fight", () => {
  const gain = (templateId: string, from: number, to: number, gained = 50) => ({ templateId, stars: 1, gained, before: { level: from, xp: 0 }, after: { level: to, xp: 10 } });

  it("a defeat with nothing found shows no reward tiles and no level line", () => {
    expect(rewardTiles(null, [], (f) => f)).toBeNull();
    expect(levelBanner([gain("H01", 3, 3, 0), gain("H02", 3, 3, 12)])).toBeNull();
  });

  it("names heroes who levelled together, grouped by the level they reached", () => {
    expect(listNames(["Kaelen"])).toBe("Kaelen");
    expect(listNames(["Kaelen", "Mira"])).toBe("Kaelen and Mira");
    expect(listNames(["Kaelen", "Elyra", "Mira"])).toBe("Kaelen, Elyra and Mira");
  });
});

describe("floor 5's crowd", () => {
  const fights = [1, 2, 3, 4, 5, 6].flatMap((seed) => [true, false].map((guest) => fightFloor(5, seed, undefined, undefined, guest)));

  it("never gives one place to two monsters that are there at the same time", () => {
    for (const battle of fights) {
      const timeline = new Timeline(battle.result, battle.units);
      const came = battle.units.filter((u) => u.side === "enemy" && battle.result.log.some((e) => e.type === "spawn" && e.units.includes(u.uid)));
      for (const [i, a] of came.entries()) {
        for (const b of came.slice(i + 1)) {
          const together = timeline.arrivalOf(a.uid) < (timeline.deaths.get(b.uid) ?? Infinity) && timeline.arrivalOf(b.uid) < (timeline.deaths.get(a.uid) ?? Infinity);
          if (together) expect(Math.hypot(postOf(a).x - postOf(b).x, postOf(a).y - postOf(b).y)).toBeGreaterThan(55);
        }
      }
    }
  });

  it("keeps every monster's post inside the part all screens show", () => {
    for (const unit of fights[0]!.units) expect(postOf(unit).x).toBeLessThan(PLAY_AREA.right - 50);
  });

  it("puts monsters that strike one hero at the same time in different lanes", () => {
    for (const battle of fights) {
      const timeline = new Timeline(battle.result, battle.units);
      const strikes = timeline.cues.filter((c) => c.hero === null && battle.units.find((u) => u.uid === c.unit)!.melee && c.skill !== "M07-S");
      for (const [i, a] of strikes.entries()) for (const b of strikes.slice(i + 1)) if (a.target === b.target && a.start < b.end && b.start < a.end) expect(a.lane).not.toBe(b.lane);
    }
  });
});
