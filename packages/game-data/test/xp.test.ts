import { describe, expect, it } from "vitest";
import { floorXp, gainXp, towerXp, xpToNext } from "@valorspire/game-data";

describe("tower experience", () => {
  it("grows by floor: full on a first clear, 30% on a repeat, 25% on a loss", () => {
    expect([1, 2, 3, 4, 5].map(floorXp)).toEqual([100, 140, 180, 220, 260]);
    expect([towerXp(260, "firstClear"), towerXp(260, "repeatClear"), towerXp(260, "loss")]).toEqual([260, 78, 65]);
  });

  it("takes a new squad to level 3 by clearing floors 1 to 4 once", () => {
    let hero = { level: 1, xp: 0 };
    const levels = [1, 2, 3, 4].map((f) => (hero = gainXp(hero, floorXp(f), 1)).level);
    expect(levels).toEqual([1, 2, 2, 3]);
  });

  it("can pass several levels at once and keeps the rest", () => {
    expect(gainXp({ level: 1, xp: 0 }, xpToNext(1) + xpToNext(2) + 7, 1)).toEqual({ level: 3, xp: 7 });
    expect(gainXp({ level: 1, xp: 0 }, xpToNext(1), 1)).toEqual({ level: 2, xp: 0 });
  });

  it("stops at the star's level cap", () => {
    expect(gainXp({ level: 19, xp: 0 }, 1_000_000, 1)).toEqual({ level: 20, xp: 0 });
    expect(gainXp({ level: 20, xp: 0 }, 500, 1)).toEqual({ level: 20, xp: 0 });
    expect(gainXp({ level: 20, xp: 0 }, 500, 2)).toEqual({ level: 20, xp: 500 });
  });

  it("rejects bad amounts", () => {
    for (const bad of [-1, 1.5, Number.NaN]) expect(() => gainXp({ level: 1, xp: 0 }, bad, 1)).toThrow(RangeError);
  });
});
