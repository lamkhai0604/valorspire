import { describe, expect, it } from "vitest";
import { floorXp, gainXp, reserveFull, towerXp, xpEfficiencyPct, xpToNext } from "@valorspire/game-data";

const after = (hero: { level: number; xp: number }, gained: number, stars: number) => {
  const { level, xp } = gainXp(hero, gained, stars);
  return { level, xp };
};

describe("tower experience", () => {
  it("matches the revised table: 100% first, 40% repeat, nothing for a defeat", () => {
    const row = (f: number) => (["firstClear", "repeatClear", "loss"] as const).map((r) => towerXp(floorXp(f), r, 1, f));
    expect([1, 2, 3, 4, 5].map(row)).toEqual([[100, 40, 0], [140, 56, 0], [180, 72, 0], [220, 88, 0], [260, 104, 0]]);
  });

  it("gives overlevelled heroes less, down to 5%, and low-level ones the full amount", () => {
    expect([5, 10, 15, 40].map((level) => towerXp(260, "repeatClear", level, 5))).toEqual([104, 52, 5, 5]);
    expect([1, 5, 6, 14, 15].map((level) => xpEfficiencyPct(level, 5))).toEqual([100, 100, 90, 10, 5]);
  });

  it("never reduces a first clear", () => {
    expect(towerXp(260, "firstClear", 40, 5)).toBe(260);
  });

  it("rounds once, at the end", () => {
    expect(towerXp(115, "repeatClear", 4, 1)).toBe(32); // 32.2
    expect(towerXp(105, "repeatClear", 4, 1)).toBe(29); // 29.4
    expect(towerXp(125, "repeatClear", 2, 1)).toBe(45);
  });

  it("takes a new squad to level 3 with 190 XP by clearing floors 1 to 4, then three repeats to level 4", () => {
    let hero = { level: 1, xp: 0 };
    for (const f of [1, 2, 3, 4]) hero = after(hero, floorXp(f), 1);
    expect(hero).toEqual({ level: 3, xp: 190 });
    for (let i = 0; i < 3; i++) hero = after(hero, towerXp(floorXp(4), "repeatClear", hero.level, 4), 1);
    expect(hero).toEqual({ level: 4, xp: 4 });
  });

  it("banks one level's worth at the cap, including the overflow of the battle that reached it", () => {
    expect(gainXp({ level: 19, xp: 0 }, xpToNext(19) + 120, 1)).toEqual({ level: 20, xp: 120, credited: xpToNext(19) + 120 });
    expect(gainXp({ level: 20, xp: 2950 }, 104, 1)).toEqual({ level: 20, xp: 3000, credited: 50 });
    expect(gainXp({ level: 20, xp: 3000 }, 104, 1)).toEqual({ level: 20, xp: 3000, credited: 0 });
    expect(reserveFull({ level: 20, xp: 3000 }, 1)).toBe(true);
    expect(reserveFull({ level: 20, xp: 2999 }, 1)).toBe(false);
  });

  it("spends the reserve once when the cap rises", () => {
    const raised = after({ level: 20, xp: 3000 }, 0, 2);
    expect(raised).toEqual({ level: 21, xp: 0 });
    expect(after(raised, 0, 2)).toEqual(raised);
  });

  it("rejects bad amounts", () => {
    for (const bad of [-1, 1.5, Number.NaN]) expect(() => gainXp({ level: 1, xp: 0 }, bad, 1)).toThrow(RangeError);
  });
});
