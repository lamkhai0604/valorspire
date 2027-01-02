import { placeholderData } from "@valorspire/game-data";
import { runBattle } from "@valorspire/sim";
import { describe, expect, it } from "vitest";
import { TRIAL_ENEMIES, TRIAL_FLOORS } from "../../../packages/game-data/src/trial.ts";
import type { UnitInfo } from "../src/battle/setup.ts";
import { Timeline, isInPlace } from "../src/battle/timeline.ts";

const fight = (seed: number) => {
  const squad = ["H01", "H02", "H04", "H03"].map((templateId, slot) => ({ templateId, slot, level: 6, stars: 1 }));
  const result = runBattle({ seed, dataVersion: "t", heroes: placeholderData.heroes, enemies: { ...placeholderData.enemies, ...TRIAL_ENEMIES }, squad, encounter: TRIAL_FLOORS[7]! });
  const heroes = ["kaelen", "elyra", "corin", "mira"] as const;
  const units: UnitInfo[] = [
    ...squad.map(({ slot }): UnitInfo => ({ uid: `A${slot}`, side: "ally", slot, home: { x: 400, y: 400 + slot * 90 }, level: 6, maxHp: 500, melee: slot === 0, look: { type: "hero", hero: heroes[slot]!, wears: [] } })),
    ...([[0, "venomSac"], [1, "goblinWarrior"], [3, "goblinArcher"]] as const).map(([slot, monster]): UnitInfo => ({ uid: `E0-${slot}`, side: "enemy", slot, home: { x: 1200, y: 400 + slot * 90 }, level: 7, maxHp: 1500, melee: slot < 2, look: { type: "monster", monster } })),
  ];
  return { result, timeline: new Timeline(result, units) };
};

describe("Venom Sac", () => {
  it("shows every beat of its poison with the health the battle gave, and nothing after a cleanse", () => {
    let beats = 0;
    let cleansed = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const { result, timeline } = fight(seed);
      const second = (tick: number) => tick / result.header.ticksPerSecond;
      const logged = result.log.filter((e) => e.type === "poison");
      expect(timeline.poisons).toEqual(logged.map((e) => ({ at: second(e.t), to: e.dst })));
      expect(timeline.hits.filter((h) => h.kind === "poison").map((h) => h.value)).toEqual(logged.filter((e) => e.value > 0).map((e) => e.value));
      for (const { at, to } of timeline.cleansed) expect(timeline.statusAt(to, "poison", at)).toBeNull();
      beats += logged.length;
      cleansed += timeline.cleansed.length;
    }
    expect(beats).toBeGreaterThan(50);
    expect(cleansed).toBeGreaterThan(0);
  });

  it("spits from where it stands, and the sac swells before the venom flies", () => {
    const spits = fight(3).timeline.cues.filter((c) => c.skill === "M08-S");
    expect(spits.length).toBeGreaterThan(0);
    for (const cue of spits) {
      expect(isInPlace(cue)).toBe(true);
      expect(cue.release - cue.start).toBeGreaterThan(0.3);
      expect(cue.impact).toBeGreaterThan(cue.release);
    }
  });
});
