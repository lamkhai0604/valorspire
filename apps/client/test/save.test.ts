import { describe, expect, it } from "vitest";
import { Save, autoGains, secondsIntoBattle, type Store } from "../src/battle/save.ts";
import { fightFloor } from "../src/battle/setup.ts";

const memory = (): Store & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
};
const HOUR = 3_600_000;

describe("prototype save", () => {
  it("pays a first clear once, then the smaller shares, and keeps a loss from using it up", () => {
    const save = new Save(null);
    expect(save.settle(1, "loss").map((g) => g.gained)).toEqual([15, 15, 15, 15]);
    expect(save.gold).toBe(0);
    expect(save.settle(1, "win")[0]).toMatchObject({ gained: 100, after: { level: 1, xp: 115 } });
    expect(save.settle(1, "win")[0]).toMatchObject({ gained: 40, after: { level: 2, xp: 5 } });
    expect([save.gold, save.highestFloor, save.levelOf("H01")]).toEqual([100, 1, 2]);
  });

  it("only repeats cleared floors, one batch at a time", () => {
    const save = new Save(null);
    save.startAuto(1, 5, 1, 0);
    expect(save.auto).toBeNull();
    save.settle(1, "win");
    save.startAuto(1, 5, 1, 0);
    save.startAuto(1, 20, 1, 0);
    expect(save.auto?.plan.requested).toBe(5);
  });

  it("a reload in the middle carries on and ends exactly like an open page", () => {
    const play = (reload: boolean) => {
      const store = memory();
      let save = new Save(store);
      save.settle(1, "win");
      save.startAuto(1, 10, 42, 1000);
      for (let t = 1000; t < 90_000; t += 700) {
        if (reload && t % 4900 < 700) save = new Save(store);
        save.tickAuto(t);
      }
      return { auto: save.auto, level: save.hero("H01") };
    };
    expect(play(true)).toEqual(play(false));
    const store = memory();
    const away = new Save(store);
    away.settle(1, "win");
    away.startAuto(1, 10, 42, 1000);
    const back = new Save(store);
    back.tickAuto(HOUR);
    expect({ auto: back.auto, level: back.hero("H01") }).toEqual(play(false));
  });

  it("sums up what a batch earned and forgets it when dismissed", () => {
    const save = new Save(null);
    save.settle(1, "win");
    save.startAuto(1, 5, 3, 0);
    save.dismissAuto();
    expect(save.auto).not.toBeNull();
    expect(secondsIntoBattle(save.auto!, 1500)).toBe(1.5);
    save.tickAuto(HOUR);
    const [kaelen] = autoGains(save.auto!);
    expect(kaelen).toMatchObject({ before: { level: 1, xp: 100 }, after: save.hero("H01") });
    expect(kaelen!.gained).toBe(40 * 2 + 36 * 3);
    save.dismissAuto();
    expect(save.auto).toBeNull();
  });

  it("does not start a batch that could give nobody XP, but does for a single point", () => {
    const at = (kaelen: number, rest: number) =>
      new Save(null, { cleared: [1], heroes: { H01: { level: 20, xp: kaelen }, H02: { level: 20, xp: rest }, H03: { level: 20, xp: rest }, H04: { level: 20, xp: rest } } });
    const full = at(3000, 3000);
    full.startAuto(1, 5, 1, 0);
    expect(full.reservesFull).toBe(true);
    expect(full.auto).toBeNull();
    const point = at(2999, 3000);
    point.startAuto(1, 5, 1, 0);
    point.tickAuto(HOUR);
    expect(point.auto?.state).toMatchObject({ stop: "reservesFull" });
    expect(autoGains(point.auto!).map((g) => g.gained)).toEqual([1, 0, 0, 0]);
    expect(at(3000, 0).reservesFull).toBe(false);
  });

  it("starts over when stored data is broken, old or refused", () => {
    const store = memory();
    for (const bad of ["{", JSON.stringify({ version: "old", gold: 999 })]) {
      store.data.set("valorspire.prototype", bad);
      expect(new Save(store).gold).toBe(0);
    }
    const refusing: Store = { getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("denied"); } };
    const save = new Save(refusing);
    save.settle(1, "win");
    expect(save.highestFloor).toBe(1);
  });

  it("levels carry into the next battle", () => {
    const hp = (level: number) => fightFloor(1, 1, () => level).units[0]!.maxHp;
    expect(hp(2)).toBeGreaterThan(hp(1));
  });
});
