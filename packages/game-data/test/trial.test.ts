import { runBattle, type BattleInput } from "@valorspire/sim";
import { describe, expect, it } from "vitest";
import { placeholderData as d, validateGameData } from "../src/index.ts";
import { TRIAL_ENEMIES, TRIAL_FLOORS, TRIAL_HEROES } from "../src/trial.ts";

const input = (floor: number, seed: number, squad = ["H01", "H02", "H04", "H03"]): BattleInput => ({
  seed, dataVersion: "trial",
  heroes: { ...d.heroes, ...TRIAL_HEROES }, enemies: { ...d.enemies, ...TRIAL_ENEMIES },
  squad: squad.map((templateId, slot) => ({ templateId, slot, level: 9, stars: 1 })),
  encounter: TRIAL_FLOORS[floor]!,
});

describe("trial content (floors 6-10, H12-H14)", () => {
  it("stays out of the game", () => {
    expect(d.floors).toHaveLength(5);
    for (const id of [...Object.keys(TRIAL_HEROES), ...Object.keys(TRIAL_ENEMIES)]) {
      expect(d.heroes[id]).toBeUndefined();
      expect(d.enemies[id]).toBeUndefined();
    }
  });

  it("fits the rules for game data", () => {
    expect(() => validateGameData({ ...d, heroes: { ...d.heroes, ...TRIAL_HEROES }, enemies: { ...d.enemies, ...TRIAL_ENEMIES } })).not.toThrow();
  });

  it("plays every floor to an end, the same way each time, also with the new heroes", () => {
    for (const floor of [6, 7, 8, 9, 10]) {
      for (const squad of [undefined, ["H01", "H12", "H14", "H03"], ["H01", "H13", "H04", "H03"]]) {
        const a = runBattle(input(floor, 11, squad));
        expect(a.reason).not.toBe("timeLimit");
        expect(runBattle(input(floor, 11, squad)).hash).toBe(a.hash);
      }
    }
  });
});
