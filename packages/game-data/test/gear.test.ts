import { describe, expect, it } from "vitest";
import { runBattle, scaleStats, type SquadMember } from "@valorspire/sim";
import { FIRST_CLEAR_GEAR, GEAR_LINES, MAX_PLUS, autoSquad, bestGear, canWear, enhanceCost, gearBonus, gearDrop, gearStats, placeholderData as d, salvageGold, type GearItem, type GearLineId } from "../src/index.ts";

const rarities = ["common", "rare", "epic"] as const;
const lines = Object.keys(GEAR_LINES) as GearLineId[];

describe("gear", () => {
  it("grows with rarity and with every enhancement", () => {
    for (const line of lines) {
      const sum = (item: GearItem) => Object.values(gearStats(item)).reduce((a, b) => a + b, 0);
      for (const rarity of rarities) for (let plus = 0; plus < MAX_PLUS; plus++) expect(sum({ line, rarity, plus: plus + 1 })).toBeGreaterThan(sum({ line, rarity, plus }));
      expect(sum({ line, rarity: "rare", plus: 0 })).toBeGreaterThan(sum({ line, rarity: "common", plus: 0 }));
      expect(sum({ line, rarity: "epic", plus: 0 })).toBeGreaterThan(sum({ line, rarity: "rare", plus: 0 }));
    }
    expect(gearStats({ line: "shield", rarity: "rare", plus: 1 })).toEqual({ atk: 9, def: 9 });
  });

  it("never pays more gold for a piece than was spent on enhancing it, apart from its fixed price", () => {
    for (const rarity of rarities) {
      let spent = 0;
      for (let plus = 0; plus <= MAX_PLUS; plus++) {
        expect(salvageGold({ line: "bow", rarity, plus }) - salvageGold({ line: "bow", rarity, plus: 0 })).toBeLessThanOrEqual(spent / 2);
        spent += enhanceCost({ line: "bow", rarity, plus });
      }
    }
  });

  it("has a weapon, an armor and a charm for every hero, and keeps to their class", () => {
    const all = lines.map((line): GearItem => ({ line, rarity: "common", plus: 0 }));
    for (const hero of Object.values(d.heroes)) expect(bestGear(hero, all).map((g) => GEAR_LINES[g.line].slot)).toEqual(["weapon", "armor", "charm"]);
    expect(canWear("mage", { line: "bow", rarity: "epic" })).toBe(false);
    expect(bestGear(d.heroes["H04"]!, all).map((g) => g.line)).toEqual(["tome", "robe", "focus"]);
  });

  it("gives every floor first clear gear that a starter or Rhea can wear, and floor 6 a harp for a summoned support", () => {
    for (const floor of d.floors) {
      const gear = FIRST_CLEAR_GEAR[floor.floor]!;
      expect(gear.length).toBeGreaterThan(0);
      for (const item of gear.filter((g) => g.line !== "harp")) expect(["H01", "H02", "H03", "H04", "H05"].some((id) => canWear(d.heroes[id]!.role, item))).toBe(true);
    }
  });

  it("drops the same thing each time a battle is settled, about as often as promised", () => {
    const drops = Array.from({ length: 4000 }, (_, i) => gearDrop(3, 77, i));
    expect(gearDrop(3, 77, 5)).toEqual(drops[5]);
    const found = drops.filter((x) => x !== null);
    expect(found.length / drops.length).toBeGreaterThan(0.31);
    expect(found.length / drops.length).toBeLessThan(0.39);
    expect(found.some((x) => x.rarity === "epic")).toBe(true);
    expect(Array.from({ length: 2000 }, (_, i) => gearDrop(1, 5, i)).some((x) => x?.rarity === "epic")).toBe(false);
  });

  it("adds flat stats after rarity, stars and level, and counts in battle", () => {
    const hero = d.heroes["H01"]!;
    const bonus = gearBonus([{ line: "shield", rarity: "common", plus: 0 }, { line: "plate", rarity: "common", plus: 0 }]);
    expect(bonus).toEqual({ atk: 5, def: 10, hp: 40 });
    const plain = scaleStats(hero.stats, 5, 2);
    expect(scaleStats(hero.stats, 5, 2, "common", bonus)).toEqual({ ...plain, hp: plain.hp + 40, atk: plain.atk + 5, def: plain.def + 10 });

    const fight = (squad: SquadMember[]) => runBattle({ seed: 3, dataVersion: d.dataVersion, heroes: d.heroes, enemies: d.enemies, encounter: d.floors[2]!.encounter, squad });
    const bare = fight(d.starterSquad);
    expect(fight(d.starterSquad.map((m) => ({ ...m, bonus: {} }))).log).toEqual(bare.log);
    expect(fight(d.starterSquad.map((m) => (m.templateId === "H02" ? { ...m, bonus: { atk: 30 } } : m))).ticks).toBeLessThan(bare.ticks);
    expect(() => fight(d.starterSquad.map((m) => ({ ...m, bonus: { atk: -1 } })))).toThrow(/gear stats/);
    expect(autoSquad([{ id: "H01", slot: 0, level: 1, xp: 0, stars: 1 }])).toEqual([{ templateId: "H01", slot: 0, level: 1, stars: 1 }]);
  });
});
