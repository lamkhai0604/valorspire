import { runBattle } from "@valorspire/sim";
import { describe, expect, it } from "vitest";
import { GEAR_LINES, ROLE_TO_CLASS, UPCOMING_HEROES, bestGear, canWear, gearDrop, placeholderData as d, summonRates, type GearItem } from "../src/index.ts";

describe("Lyra and Aurel (upcoming heroes)", () => {
  it("have full kits and fight every floor without a validation error", () => {
    const heroes = { ...d.heroes, ...UPCOMING_HEROES };
    for (const f of d.floors) {
      const r = runBattle({ seed: 3, dataVersion: d.dataVersion, heroes, enemies: d.enemies, squad: ["H01", "H07", "H10", "H02"].map((templateId, slot) => ({ templateId, slot, level: 5, stars: 1 })), encounter: f.encounter });
      const used = new Set(r.log.filter((e) => e.type === "cast").map((e) => (e as { skill: string }).skill));
      expect(used.has("H07-ATK") || used.has("H07-A")).toBe(true);
      expect(used.has("H10-ATK") || used.has("H10-A")).toBe(true);
    }
    expect(UPCOMING_HEROES.H07).toMatchObject({ role: "support", rarity: "epic" });
    expect(UPCOMING_HEROES.H10).toMatchObject({ role: "healer", rarity: "common" });
    expect(ROLE_TO_CLASS.support).toBe("support");
  });

  it("stay out of the summon pool, so the rates and the welcome gift are unchanged", () => {
    expect(Object.keys(d.heroes).filter((id) => id === "H07" || id === "H10")).toEqual([]);
    expect(summonRates(d.heroes)).toEqual({ common: 700, rare: 250, epic: 50 });
  });

  it("give Lyra a harp, a robe and the shared charms, and never a staff or a tome", () => {
    const item = (line: keyof typeof GEAR_LINES): GearItem => ({ line, rarity: "common", plus: 0 });
    expect(["harp", "robe", "focus", "vigor", "ward"].every((l) => canWear("support", item(l as keyof typeof GEAR_LINES)))).toBe(true);
    expect(["staff", "tome", "shield", "might"].some((l) => canWear("support", item(l as keyof typeof GEAR_LINES)))).toBe(false);
    expect(bestGear(UPCOMING_HEROES.H07!, [item("staff"), item("harp"), item("robe"), item("focus")]).map((g) => g.line)).toEqual(["harp", "robe", "focus"]);
  });

  it("the harp line does not drop yet, so earlier repeat drops stay the same", () => {
    const lines = new Set<string>();
    for (let seed = 1; seed <= 3000; seed++) {
      const drop = gearDrop(5, seed, seed % 10);
      if (drop) lines.add(drop.line);
    }
    expect(lines.has("harp")).toBe(false);
    expect(lines.size).toBe(13);
  });
});
