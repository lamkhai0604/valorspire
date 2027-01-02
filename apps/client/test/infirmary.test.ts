import { infirmarySeconds } from "@valorspire/game-data";
import { describe, expect, it } from "vitest";
import { Save, type Store } from "../src/battle/save.ts";
import { BaseWorld } from "../src/world/base-world.ts";

const memory = (): Store => {
  const kept = new Map<string, string>();
  return { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => void kept.set(key, value) };
};

describe("infirmary", () => {
  it("rests whoever fell, also in a win, from the end of the battle and through a reload", () => {
    const store = memory();
    const save = new Save(store);
    save.settle(1, "win", ["H01"], 10_000);
    const rest = infirmarySeconds(1, 1);
    expect(rest).toBe(132);
    for (const s of [save, new Save(store)]) {
      expect(s.resting(10_000)).toEqual(["H01"]);
      expect(s.restLeft("H01", 10_000 + 32_000)).toBe(100);
      expect(s.squadReady(10_000 + rest * 1000 - 1)).toBe(false);
      expect(s.squadReady(10_000 + rest * 1000)).toBe(true);
    }
  });

  it("gives a wiped out squad nothing and keeps it from starting a repeat", () => {
    const save = new Save(null, { cleared: [1] });
    const { gains, first } = save.settle(2, "loss", ["H01", "H02", "H03", "H04"], 0);
    expect(first).toBeNull();
    expect(gains.map((g) => g.gained)).toEqual([0, 0, 0, 0]);
    expect([save.gold, save.shards, save.highestFloor]).toEqual([0, 0, 1]);
    save.startAuto(1, 1, 1, 60_000);
    expect(save.auto).toBeNull();
    save.startAuto(1, 1, 1, infirmarySeconds(1, 1) * 1000);
    expect(save.auto).not.toBeNull();
  });

  it("lets another hero take the place of one who rests", () => {
    const save = new Save(null, { cleared: [1, 2, 3, 4] });
    save.settle(5, "win", ["H01"], 0);
    expect(save.squadReady(1000)).toBe(false);
    expect(save.setLineup(["H05", "H02", "H04", "H03"], "2-2")).toBe(true);
    expect(save.squadReady(1000)).toBe(true);
  });

  it("rests the fallen of a batch from the end of its last battle, however late the player returns", () => {
    for (let seed = 1; seed < 40; seed++) {
      const save = new Save(null, { cleared: [1, 2, 3, 4] });
      save.startAuto(4, 5, seed, 0);
      save.tickAuto(3_600_000);
      const { state } = save.auto!;
      const fallen = state.battles.at(-1)!.fallen;
      if (fallen.length === 0) continue;
      const end = state.endTick! * 100;
      expect(save.resting(end).sort()).toEqual([...fallen].sort());
      expect(save.resting(3_600_000)).toEqual([]);
      return;
    }
    throw new Error("nobody fell");
  });

  it("takes the wounded off the square and lets them out at the door", () => {
    const world = new BaseWorld({ strolling: false });
    world.setAway(new Set(["kaelen"]));
    expect(world.selected).not.toBe("kaelen");
    const spot = world.heroes[0]!.walker.position;
    expect(world.pick({ x: spot.x, y: spot.y - 50 })).not.toMatchObject({ type: "hero", hero: { art: { id: "kaelen" } } });
    world.setAway(new Set());
    expect(world.heroes[0]!.away).toBe(false);
    world.setAway(new Set(["kaelen", "elyra", "mira", "corin"]));
    expect(world.selectedHero).toBeDefined();
  });
});
