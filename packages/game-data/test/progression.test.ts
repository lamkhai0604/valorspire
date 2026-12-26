import { describe, expect, it } from "vitest";
import {
  ASCENSION_MIN_LEVEL,
  CLASS_STATS,
  EXAMPLE_TALENTS,
  HERO_CLASSES,
  POTENTIAL_CEILING_PCT_BY_ORIGIN_STARS,
  applyTalent,
  canAscend,
  suggestedClasses,
  type CardStats,
} from "@valorspire/game-data";

const kaelen: CardStats = { hp: 75, atk: 92, def: 55, mag: 20, spd: 68, luk: 35 };

describe("hero design v0.1 contracts", () => {
  it("has seven classes, each leaning on two card stats", () => {
    expect(HERO_CLASSES).toHaveLength(7);
    for (const c of HERO_CLASSES) expect(CLASS_STATS[c].primary).not.toBe(CLASS_STATS[c].secondary);
  });

  it("suggests classes from the two highest stats, as in the sketch's examples", () => {
    // Kaelen: ATK 92 and HP 75 are highest → warrior.
    expect(suggestedClasses(kaelen)).toEqual(["warrior"]);
    // ATK and SPD highest → archer or assassin, the player's choice.
    expect(suggestedClasses({ ...kaelen, hp: 10 })).toEqual(["assassin", "archer"]);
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
