import { describe, expect, it } from "vitest";
import { LEVEL_GROWTH_PCT, permanentStat, scaleStats, type Rarity } from "../src/index.ts";

const atk = (rarity: Rarity, stars: number, flat = 0) => permanentStat({ base: 100, rarity, stars, level: 1, flat });

describe("hero progression v0.2 §2: permanent stats", () => {
  it("matches the reference ATK table", () => {
    const row = (r: Rarity) => [1, 2, 3, 4, 5, 6].map((s) => atk(r, s));
    expect(row("common")).toEqual([100, 110, 120, 130, 140, 150]);
    expect(row("rare")).toEqual([115, 125, 135, 145, 155, 165]);
    expect(row("epic")).toEqual([130, 140, 150, 160, 170, 180]);
  });

  it("matches the worked comparison: a trained common beats a less trained epic", () => {
    expect(atk("common", 5, 50 + 60 + 80)).toBe(330);
    expect(atk("epic", 3, 50 + 20 + 60)).toBe(280);
  });

  it("adds level gains to the base instead of multiplying them by rarity or stars", () => {
    const gain = (r: Rarity, s: number) => permanentStat({ base: 100, rarity: r, stars: s, level: 11 }) - atk(r, s);
    expect(gain("common", 1)).toBe(10 * LEVEL_GROWTH_PCT);
    expect(gain("epic", 6)).toBe(10 * LEVEL_GROWTH_PCT);
  });

  it("keeps hundredths until the end, then rounds down once", () => {
    // 19 × 1.15 = 21.85 and 19 × 0.08 = 1.52. Rounding each part would give 22.
    expect(permanentStat({ base: 19, rarity: "rare", stars: 1, level: 2 })).toBe(23);
  });

  it("rejects stars outside 1-6", () => {
    for (const stars of [0, 7, 1.5]) expect(() => atk("common", stars)).toThrow(RangeError);
  });

  it("leaves speed, range and crit alone", () => {
    const base = { hp: 100, atk: 10, def: 10, matk: 10, mdef: 10, attackIntervalTicks: 12, range: 3, critPerMille: 80 };
    expect(scaleStats(base, 50, 6, "epic")).toMatchObject({ attackIntervalTicks: 12, range: 3, critPerMille: 80 });
  });
});
