import { describe, expect, it } from "vitest";
import { EPIC_GUARANTEE, SUMMON_RATES, placeholderData, summon, summonRates, type SummonRequest } from "../src/index.ts";

const hero = (id: string, rarity: "common" | "rare" | "epic") => [id, { id, rarity }] as const;
const FULL = Object.fromEntries([hero("C1", "common"), hero("C2", "common"), hero("R1", "rare"), hero("E1", "epic"), hero("E2", "epic")]);
const ask = (over: Partial<SummonRequest> = {}): SummonRequest => ({ count: 10, seed: 1, pity: 0, wish: null, owned: new Set(), ...over });

describe("summon", () => {
  it("gives the shown rates, with the guarantee on top", () => {
    const seen = { common: 0, rare: 0, epic: 0 };
    let pity = 0;
    for (let seed = 0; seed < 40_000; seed++) {
      const r = summon(FULL, ask({ count: 1, seed, pity }));
      pity = r.pity;
      seen[r.results[0]!.rarity] += 1;
    }
    expect(seen.common / 40_000).toBeCloseTo(0.695, 1);
    expect(seen.rare / 40_000).toBeCloseTo(0.248, 1);
    expect(seen.epic / 40_000).toBeGreaterThan(0.05);
    expect(seen.epic / 40_000).toBeLessThan(0.065);
  });

  it("never makes the player wait longer than the guarantee, also across groups of ten", () => {
    let pity = 0;
    let since = 0;
    for (let seed = 0; seed < 3000; seed++) {
      const r = summon(FULL, ask({ seed, pity }));
      for (const { rarity } of r.results) {
        since = rarity === "epic" ? 0 : since + 1;
        expect(since).toBeLessThan(EPIC_GUARANTEE);
      }
      pity = r.pity;
      expect(pity).toBe(since);
    }
  });

  it("holds a Rare or better in every ten, and turns every Epic into the wished one", () => {
    for (let seed = 0; seed < 500; seed++) {
      const { results } = summon(FULL, ask({ seed, wish: "E2" }));
      expect(results.some((r) => r.rarity !== "common")).toBe(true);
      expect(results.every((r) => r.rarity !== "epic" || r.heroId === "E2")).toBe(true);
    }
  });

  it("marks only the first copy as new", () => {
    const { results } = summon({ C1: { id: "C1", rarity: "common" } }, ask());
    expect(results.map((r) => r.fresh)).toEqual([true, ...Array(9).fill(false)]);
  });

  it("the first ten hold a new hero", () => {
    const owned = new Set(["C1", "R1", "E1", "E2"]);
    for (let seed = 0; seed < 300; seed++) expect(summon(FULL, ask({ seed, owned, welcome: true })).results.some((r) => r.fresh)).toBe(true);
  });

  it("the same seed gives the same calls", () => {
    expect(summon(FULL, ask({ seed: 77 }))).toEqual(summon(FULL, ask({ seed: 77 })));
  });

  it("shows honest rates while a rarity has no heroes", () => {
    expect(summonRates(FULL)).toEqual(SUMMON_RATES);
    expect(summonRates(placeholderData.heroes)).toEqual({ common: 700, rare: 250, epic: 50 });
    expect(Object.values(summonRates({ C1: { id: "C1", rarity: "common" } })).reduce((a, b) => a + b)).toBe(1000);
  });
});
