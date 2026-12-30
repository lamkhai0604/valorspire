import { describe, expect, it } from "vitest";
import { FLOOR_MATERIALS, FORGE_RECIPES, GEAR_LINES, MATERIAL_IDS, addMaterials, bestGear, canForge, canWear, floorMaterials, gearDrop, gearDropRules, payForge, placeholderData as d, repeatMaterials } from "../src/index.ts";

describe("floor materials (loot rules 1)", () => {
  it("has a first-clear and a repeat row for floors 1 to 10, and every built floor is covered", () => {
    for (let floor = 1; floor <= 10; floor++) {
      const row = FLOOR_MATERIALS[floor]!;
      expect(Object.values(row.first).every((n) => Number.isInteger(n) && n! > 0)).toBe(true);
      expect(Object.values(row.repeat).every((n) => Number.isInteger(n) && n! > 0)).toBe(true);
    }
    for (const f of d.floors) expect(() => floorMaterials(f.floor, "repeat")).not.toThrow();
    expect(() => floorMaterials(11, "first")).toThrow();
  });

  it("keeps the Warden Seal a one-time milestone that repeats never give", () => {
    for (let floor = 1; floor <= 10; floor++) expect(FLOOR_MATERIALS[floor]!.repeat.wardenSeal).toBeUndefined();
    expect(FLOOR_MATERIALS[10]!.first.wardenSeal).toBe(1);
  });

  it("adds bags in whole numbers and counts repeats exactly", () => {
    expect(addMaterials({ hide: 1 }, { hide: 2, starshard: 1 }, {})).toEqual({ hide: 3, starshard: 1 });
    expect(repeatMaterials(6, 10)).toEqual({ ironScrap: 20 });
    expect(repeatMaterials(5, 0)).toEqual({});
    expect(Object.keys(addMaterials(...MATERIAL_IDS.map((id) => ({ [id]: 1 })))).sort()).toEqual([...MATERIAL_IDS].sort());
  });
});

describe("alternative Common lines and the forge", () => {
  const alternatives = ["bastion", "sentinel", "longwatch", "duskwatch", "hearth", "wardbound"] as const;

  it("are a sideways choice for one role each, never dropped by repeats", () => {
    const lines = new Set<string>();
    for (let seed = 1; seed <= 3000; seed++) {
      const drop = gearDrop(5, seed, seed % 10);
      if (drop) lines.add(drop.line);
    }
    for (const id of alternatives) {
      expect(lines.has(id)).toBe(false);
      expect(GEAR_LINES[id].roles).toHaveLength(1);
    }
    // Bastion trades attack for defence against the shield; Equip best still keeps the shield for a damage-first score.
    const tank = d.heroes.H01!;
    expect(canWear(tank.role, { line: "bastion", rarity: "common" })).toBe(true);
    expect(bestGear(tank, [{ line: "shield", rarity: "common", plus: 0 }, { line: "bastion", rarity: "common", plus: 0 }]).map((g) => g.line)).toHaveLength(1);
  });

  it("forges for exactly its price and refuses a wallet that cannot pay", () => {
    const recipe = FORGE_RECIPES.find((r) => r.line === "bastion")!;
    expect(recipe).toMatchObject({ material: "ironScrap", count: 3, ore: 2, gold: 100 });
    const wallet = { gold: 150, ore: 2, materials: { ironScrap: 3, hide: 1 } };
    expect(payForge(wallet, recipe)).toEqual({ gold: 50, ore: 0, materials: { ironScrap: 0, hide: 1 } });
    expect(canForge({ ...wallet, ore: 1 }, recipe)).toBe(false);
    expect(() => payForge({ ...wallet, materials: { ironScrap: 2 } }, recipe)).toThrow();
    // The floor 3 first clear alone pays the material for one iron recipe.
    expect((FLOOR_MATERIALS[3]!.first.ironScrap ?? 0) >= recipe.count).toBe(true);
  });

  it("declares gear odds for every floor up to 10 and refuses a floor without them", () => {
    for (let floor = 1; floor <= 10; floor++) expect(gearDropRules(floor).chance).toBe(35);
    expect(() => gearDropRules(11)).toThrow();
    // Kept odds decide the drop, not the table of the day.
    expect(gearDrop(5, 42, 1, { chance: 0, rare: 0, epic: 0 })).toBeNull();
  });

  it("leave earlier repeat drops on floors 1 to 5 as they were", () => {
    // Fixed values from before the alternative lines existed.
    expect([1, 2, 3, 4, 5, 6, 7, 8].map((n) => gearDrop(4, n * 7919, n))).toMatchSnapshot();
  });
  it("keeps the drop way and ordered pool with the odds, and pays only by them", () => {
    const rules = gearDropRules(5);
    expect(rules).toMatchObject({ algorithm: 1, pool: ["shield", "greatsword", "bow", "daggers", "staff", "tome", "plate", "coat", "robe", "vigor", "might", "focus", "ward"] });
    // Odds kept before the pool was stored pay exactly as pool 1 does.
    const { algorithm, pool, ...bare } = rules;
    for (let n = 0; n < 200; n++) expect(gearDrop(5, 31, n, bare)).toEqual(gearDrop(5, 31, n, rules));
    const one = { ...rules, chance: 100, pool: ["ward" as const] };
    for (let n = 0; n < 50; n++) expect(gearDrop(5, 31, n, one)!.line).toBe("ward");
    expect(() => gearDrop(5, 31, 0, { ...rules, algorithm: 2 })).toThrow();
    expect(() => gearDrop(5, 31, 0, { ...rules, pool: [] })).toThrow();
  });
});
