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

  const gainsNew = (r: ReturnType<typeof summon>) => r.results.some((x) => x.fresh) || r.welcomeGift !== null;

  it("the first ten bring a new hero", () => {
    const owned = new Set(["C1", "R1", "E1", "E2"]);
    for (let seed = 0; seed < 300; seed++) expect(gainsNew(summon(FULL, ask({ seed, owned, welcome: true })))).toBe(true);
  });

  it("never changes a call: the welcome only adds a gift beside them (rules 3)", () => {
    const pool = placeholderData.heroes;
    for (const owned of [new Set(["H01", "H02", "H03", "H04", "H05"]), new Set(["H01", "H02", "H03", "H04", "H05", "H06", "H09"])]) {
      for (let seed = 0; seed < 3000; seed++) {
        const plain = summon(pool, ask({ seed, owned }));
        const r = summon(pool, ask({ seed, owned, welcome: true, wish: null }));
        expect(r.results).toEqual(plain.results);
        expect(r.pity).toBe(plain.pity);
        expect(plain.welcomeGift).toBeNull();
        // A gift only when no call is new, and the gift is always a hero the player does not have.
        if (r.welcomeGift) {
          expect(r.results.some((x) => x.fresh)).toBe(false);
          expect(owned.has(r.welcomeGift.heroId)).toBe(false);
          expect(r.welcomeGift.rarity).not.toBe("epic");
        } else expect(r.results.some((x) => x.fresh)).toBe(true);
      }
    }
  });

  it("gives the gift when every call is an owned Rare or Epic (GD-R01b, seed 18545)", () => {
    const owned = new Set(["H01", "H02", "H03", "H04", "H05", "H06", "H09"]);
    const r = summon(placeholderData.heroes, ask({ seed: 18545, owned, welcome: true }));
    expect(r.results.map((x) => x.rarity)).toEqual(["rare", "rare", "rare", "epic", "rare", "rare", "rare", "rare", "rare", "rare"]);
    expect(r.results.some((x) => x.fresh)).toBe(false);
    expect(r.welcomeGift).toEqual({ heroId: "H08", rarity: "common", fresh: true });
    expect(r.pity).toBe(6);
  });

  it("keeps seed 268 as drawn and adds the gift (GD-R01)", () => {
    const owned = new Set(["H01", "H02", "H03", "H04", "H05"]);
    const r = summon(placeholderData.heroes, ask({ seed: 268, owned, welcome: true }));
    expect(r.results).toEqual(summon(placeholderData.heroes, ask({ seed: 268, owned })).results);
    expect(r.welcomeGift).toEqual({ heroId: "H08", rarity: "common", fresh: true });
  });

  it("brings a new hero for every roster that still lacks a Rare or Common hero, and every Epic stays the wished one", () => {
    const pool = placeholderData.heroes;
    const lower = Object.values(pool).filter((h) => h.rarity !== "epic").map((h) => h.id);
    const extras = lower.filter((id) => !["H01", "H02", "H03", "H04"].includes(id));
    for (let mask = 0; mask < 2 ** extras.length; mask++) {
      const owned = new Set(["H01", "H02", "H03", "H04", "H05", ...extras.filter((_, i) => mask & (1 << i))]);
      if (lower.every((id) => owned.has(id))) continue;
      for (let seed = 0; seed < 2000; seed++) {
        const r = summon(pool, ask({ seed, owned, welcome: true, wish: "H05" }));
        expect(gainsNew(r), `mask ${mask} seed ${seed}`).toBe(true);
        expect(r.results.every((x) => x.rarity !== "epic" || x.heroId === "H05")).toBe(true);
      }
    }
  });

  it("gives the gift for synthetic call patterns with no Common call, also all Epic", () => {
    const pool = Object.fromEntries([hero("C1", "common"), hero("R1", "rare"), hero("E1", "epic")]);
    // Pity at the edge makes the first call Epic. Owned Rare and Epic, only the Common is unknown.
    const owned = new Set(["R1", "E1"]);
    for (let seed = 0; seed < 500; seed++) {
      const r = summon(pool, ask({ seed, owned, welcome: true, pity: EPIC_GUARANTEE - 1 }));
      expect(r.results[0]!.rarity).toBe("epic");
      expect(gainsNew(r)).toBe(true);
    }
    // Every call Epic: the Epic stays and the gift still comes.
    const allEpic = summon(pool, ask({ count: 1, seed: 3, owned, welcome: true, pity: EPIC_GUARANTEE - 1 }));
    expect(allEpic.results).toEqual([{ heroId: "E1", rarity: "epic", fresh: false }]);
    expect(allEpic.welcomeGift).toEqual({ heroId: "C1", rarity: "common", fresh: true });
  });

  it("gives nothing extra when every Rare and Common hero is owned", () => {
    const owned = new Set(Object.keys(placeholderData.heroes).filter((id) => placeholderData.heroes[id]!.rarity !== "epic"));
    for (let seed = 0; seed < 200; seed++) expect(summon(placeholderData.heroes, ask({ seed, owned, welcome: true }))).toEqual(summon(placeholderData.heroes, ask({ seed, owned })));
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
