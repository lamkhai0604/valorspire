import { describe, expect, it } from "vitest";
import {
  ASCENSION_MIN_LEVEL,
  CLASS_STATS,
  EXAMPLE_TALENTS,
  HERO_CLASSES,
  POTENTIAL_CEILING_PCT_BY_ORIGIN_STARS,
  applyTalent,
  canAscend,
  suggestClasses,
  type CardStats,
} from "@valorspire/game-data";

const kaelen: CardStats = { hp: 75, atk: 92, def: 55, mag: 20, spd: 68, luk: 35 };

describe("hero design v0.1 contracts", () => {
  it("has seven classes, each leaning on two card stats", () => {
    expect(HERO_CLASSES).toHaveLength(7);
    for (const c of HERO_CLASSES) expect(CLASS_STATS[c].primary).not.toBe(CLASS_STATS[c].secondary);
  });

  it("suggests exactly two classes from the six stats (§8), the sketch's card leaning warrior", () => {
    const top = suggestClasses(kaelen);
    expect(top.map((t) => t.heroClass)).toEqual(["warrior", "archer"]);
    expect(top[0]).toEqual({ heroClass: "warrior", primary: "atk", secondary: "hp", score: 2 * 92 + 75 });
  });

  it("the talent can change the suggestion", () => {
    const mage: CardStats = { hp: 60, atk: 60, def: 50, mag: 58, spd: 50, luk: 10 };
    expect(suggestClasses(mage)[0]!.heroClass).toBe("warrior");
    const mana = EXAMPLE_TALENTS.find((t) => t.id === "T-DEEP-MANA")!;
    expect(suggestClasses(mage, mana)[0]!.heroClass).toBe("healer");
  });

  it("breaks ties by class order so the answer is stable", () => {
    const flat: CardStats = { hp: 50, atk: 50, def: 50, mag: 50, spd: 50, luk: 50 };
    expect(suggestClasses(flat).map((t) => t.heroClass)).toEqual(["tanker", "warrior"]);
  });

  it("applies a stat talent once and leaves the rest of the card alone", () => {
    const will = EXAMPLE_TALENTS.find((t) => t.id === "T-BATTLE-WILL")!;
    expect(applyTalent(kaelen, will)).toEqual({ ...kaelen, atk: 105 });
    const miner = EXAMPLE_TALENTS.find((t) => t.id === "T-MINER")!;
    expect(applyTalent(kaelen, miner)).toEqual(kaelen);
    expect(new Set(EXAMPLE_TALENTS.map((t) => t.id)).size).toBe(EXAMPLE_TALENTS.length);
  });

  it("gates each star by level 20 / 35 / 50 / 60, checked one level below and at the threshold", () => {
    expect(ASCENSION_MIN_LEVEL).toEqual({ 2: 20, 3: 35, 4: 50, 5: 60 });
    for (const [star, lvl] of [[1, 20], [2, 35], [3, 50], [4, 60]] as const) {
      expect(canAscend(star, lvl - 1)).toBe(false);
      expect(canAscend(star, lvl)).toBe(true);
    }
    expect(canAscend(5, 999)).toBe(false);
    expect(canAscend(0, 99)).toBe(false);
  });

  it("option B: potential ceiling rises with original stars", () => {
    expect(POTENTIAL_CEILING_PCT_BY_ORIGIN_STARS).toHaveLength(5);
    const v = [...POTENTIAL_CEILING_PCT_BY_ORIGIN_STARS];
    expect(v).toEqual([...v].sort((a, b) => a - b));
    expect(v[0]).toBe(100);
  });
});
