import { runBattle, type BattleInput } from "@valorspire/sim";
import { describe, expect, it } from "vitest";
import { gearBonus, placeholderData as d, validateGameData, type GearItem } from "../src/index.ts";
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

  it("raises the floor 8 shield while Wren's dives are ready, so she removes most of them", () => {
    const bonus = { H01: [{ line: "shield", rarity: "common", plus: 1 }, { line: "plate", rarity: "common", plus: 0 }, { line: "ward", rarity: "epic", plus: 0 }], H13: [{ line: "daggers", rarity: "common", plus: 1 }], H04: [{ line: "tome", rarity: "common", plus: 1 }], H03: [{ line: "staff", rarity: "common", plus: 1 }, { line: "robe", rarity: "rare", plus: 0 }] } satisfies Record<string, GearItem[]>;
    let raised = 0;
    let removed = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const battle = input(8, seed, ["H01", "H13", "H04", "H03"]);
      const r = runBattle({ ...battle, squad: battle.squad.map((m) => ({ ...m, level: 7, bonus: gearBonus(bonus[m.templateId as keyof typeof bonus]) })) });
      const wren = r.allies.find((a) => a.templateId === "H13")!.uid;
      for (const e of r.log) {
        if (e.type === "shield" && e.skill === "M09-B") raised++;
        if (e.type === "remove" && e.status === "shield" && e.src === wren) removed++;
      }
    }
    expect(removed / raised).toBeGreaterThan(0.5);
  });
});
