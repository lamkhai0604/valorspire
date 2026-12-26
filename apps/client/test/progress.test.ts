import { describe, expect, it } from "vitest";
import { Progress } from "../src/battle/progress.ts";
import { fightFloor } from "../src/battle/setup.ts";

describe("prototype progress", () => {
  it("gives full experience once, a smaller share after that, and levels the squad", () => {
    const progress = new Progress();
    expect(progress.settle(1, "win").map((g) => g.gained)).toEqual([100, 100, 100, 100]);
    expect(progress.settle(1, "win")[0]).toMatchObject({ gained: 30, before: { level: 1, xp: 100 }, after: { level: 1, xp: 130 } });
    expect(progress.settle(1, "loss")[0]).toMatchObject({ gained: 25, after: { level: 2, xp: 5 }, needed: 300 });
    expect(progress.levelOf("H01")).toBe(2);
  });

  it("a loss does not use up the first clear", () => {
    const progress = new Progress();
    progress.settle(1, "loss");
    expect(progress.settle(1, "win")[0]!.gained).toBe(100);
  });

  it("levels carry into the next battle", () => {
    const hp = (level: number) => fightFloor(1, 1, () => level).units[0]!.maxHp;
    expect(hp(2)).toBeGreaterThan(hp(1));
  });
});
