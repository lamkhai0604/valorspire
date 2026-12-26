import { describe, expect, it } from "vitest";
import { Save, autoGains, secondsIntoBattle, type Store } from "../src/battle/save.ts";
import { fightFloor } from "../src/battle/setup.ts";

const memory = (): Store & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
};
const HOUR = 3_600_000;

describe("prototype save", () => {
  it("pays a first clear once, and keeps a loss from using it up", () => {
    const save = new Save(null);
    const loss = save.settle(1, "loss");
    expect(loss.first).toBeNull();
    expect(loss.gains.map((g) => g.gained)).toEqual([15, 15, 15, 15]);
    expect(save.gold).toBe(0);
    const win = save.settle(1, "win");
    expect(win.first).toMatchObject({ gold: 100, souls: { H01: 1 } });
    expect(win.gains[0]).toMatchObject({ gained: 100, after: { level: 1, xp: 115 } });
    expect([save.gold, save.highestFloor, save.hero("H01").souls, save.hero("H02").souls]).toEqual([100, 1, 1, 0]);
    expect(save.settle(1, "win").first).toBeNull();
  });

  it("raises a hero once per Soul price, uses its reserve, and shows in battle", () => {
    const save = new Save(null);
    save.ascend("H01");
    expect(save.hero("H01").stars).toBe(1);
    save.settle(1, "win");
    const before = fightFloor(1, 1, save.squad).units[0]!.maxHp;
    save.startAuto(1, 5, 1, 0);
    expect(save.canAscend("H01")).toBe(false);
    save.tickAuto(HOUR);
    save.ascend("H01");
    save.ascend("H01");
    expect(save.hero("H01")).toMatchObject({ stars: 2, souls: 0 });
    expect(fightFloor(1, 1, save.squad).units[0]!.maxHp).toBeGreaterThan(before);
    const full = new Save(null, { cleared: [1], heroes: { H01: { level: 20, xp: 3000, stars: 1, souls: 1 } } });
    full.ascend("H01");
    expect(full.hero("H01")).toEqual({ level: 21, xp: 0, stars: 2, souls: 0 });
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
      for (let t = 1000; t < 150_000; t += 700) {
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
    expect(secondsIntoBattle(save.auto!, 1500)).toBe(-3.5); // Gathering for 5 seconds first.
    expect(secondsIntoBattle(save.auto!, 6500)).toBe(1.5);
    save.tickAuto(HOUR);
    const [kaelen] = autoGains(save.auto!);
    expect(kaelen).toMatchObject({ before: { level: 1, xp: 100 }, after: { level: save.hero("H01").level, xp: save.hero("H01").xp } });
    expect(kaelen!.gained).toBe(40 * 2 + 36 * 3);
    save.dismissAuto();
    expect(save.auto).toBeNull();
  });

  it("does not start a batch that could give nobody XP, but does for a single point", () => {
    const at = (kaelen: number, rest: number) =>
      new Save(null, { cleared: [1], heroes: { H01: { level: 20, xp: kaelen, stars: 1, souls: 0 }, H02: { level: 20, xp: rest, stars: 1, souls: 0 }, H03: { level: 20, xp: rest, stars: 1, souls: 0 }, H04: { level: 20, xp: rest, stars: 1, souls: 0 } } });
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
    const hp = (level: number) => fightFloor(1, 1, new Save(null).squad.map((m) => ({ ...m, level }))).units[0]!.maxHp;
    expect(hp(2)).toBeGreaterThan(hp(1));
  });
});
