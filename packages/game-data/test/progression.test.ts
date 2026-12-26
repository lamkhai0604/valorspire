import { describe, expect, it } from "vitest";
import {
  EXAMPLE_TALENTS,
  ROLE_TO_CLASS,
  STAR_STEPS,
  applyTalent,
  levelCap,
  nextStar,
  placeholderData,
  totalCopies,
  trainingBudget,
  type CardStats,
} from "@valorspire/game-data";
import { MAX_LEVEL, MAX_STARS } from "@valorspire/sim";

const kaelen: CardStats = { hp: 75, atk: 92, def: 55, mag: 20, spd: 68, luk: 35 };

describe("hero progression v0.2", () => {
  it("needs 1, 2, 5, 10, 18 and 30 copies in total for 1 to 6 stars", () => {
    expect(STAR_STEPS.map((s) => totalCopies(s.stars))).toEqual([1, 2, 5, 10, 18, 30]);
  });

  it("raises the level cap and training budget with every star, up to the engine's limits", () => {
    expect(STAR_STEPS.map((s) => levelCap(s.stars))).toEqual([20, 30, 40, 60, 80, 100]);
    expect(STAR_STEPS.map((s) => trainingBudget(s.stars))).toEqual([50, 80, 110, 140, 170, 200]);
    expect(STAR_STEPS).toHaveLength(MAX_STARS);
    expect(levelCap(MAX_STARS)).toBe(MAX_LEVEL);
  });

  it("offers the next star, and nothing after the last", () => {
    expect(nextStar(1)).toMatchObject({ stars: 2, souls: 1 });
    expect(nextStar(5)).toMatchObject({ stars: 6, souls: 12 });
    expect(nextStar(6)).toBeNull();
    for (const stars of [0, 7]) expect(() => nextStar(stars)).toThrow(RangeError);
  });

  it("gives the registry heroes their fixed classes", () => {
    const classOf = (id: string) => ROLE_TO_CLASS[placeholderData.heroes[id]!.role];
    expect(["H01", "H02", "H03", "H04", "H05"].map(classOf)).toEqual(["tanker", "archer", "healer", "mage", "warrior"]);
  });

  it("applies a stat talent once and leaves the rest of the card alone", () => {
    const will = EXAMPLE_TALENTS.find((t) => t.id === "T-BATTLE-WILL")!;
    expect(applyTalent(kaelen, will)).toEqual({ ...kaelen, atk: 105 });
    const miner = EXAMPLE_TALENTS.find((t) => t.id === "T-MINER")!;
    expect(applyTalent(kaelen, miner)).toEqual(kaelen);
    expect(new Set(EXAMPLE_TALENTS.map((t) => t.id)).size).toBe(EXAMPLE_TALENTS.length);
  });
});
