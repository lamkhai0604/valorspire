import { describe, expect, it } from "vitest";
import { Save, autoGains, batchLooks, secondsIntoBattle, type Store } from "../src/battle/save.ts";
import { fightFloor, stageBattle } from "../src/battle/setup.ts";
import { autoSquad, currentAutoBattle } from "@valorspire/game-data";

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

  it("pays floor materials once with the first clear, for every repeated win, and never for a loss", () => {
    const store = memory();
    const save = new Save(store);
    save.settle(1, "loss");
    expect(save.materials).toEqual({});
    expect(save.settle(1, "win").first!.materials).toEqual({ starshard: 3 });
    expect(save.materials).toEqual({ starshard: 3 });
    save.startAuto(1, 10, 1, 0);
    save.tickAuto(HOUR);
    const run = save.auto!;
    const wins = run.state.battles.filter((b) => b.outcome === "win").length;
    expect(wins).toBeGreaterThan(0);
    expect(run.materials).toEqual({ starshard: wins });
    expect(save.materials).toEqual({ starshard: 3 + wins });
    // Settling again later pays nothing twice, also after a reload.
    save.tickAuto(2 * HOUR);
    const again = new Save(store);
    again.tickAuto(3 * HOUR);
    expect(again.materials).toEqual({ starshard: 3 + wins });
  });

  it("pays a batch by the loot rules kept when it started, also across a reload (L39-R01)", () => {
    const store = memory();
    const save = new Save(store, { cleared: [1] });
    save.startAuto(1, 10, 1, 0);
    expect(save.auto!.loot).toMatchObject({ rules: 1, repeat: { starshard: 1 }, gear: { chance: 35, rare: 8, epic: 0 } });
    save.tickAuto(90_000);
    const paid = save.auto!.state.battles.filter((b) => b.outcome === "win").length;
    expect(save.materials).toEqual({ starshard: paid });
    // Stand in for a rule change between two visits: the batch keeps its own copy.
    const stored = JSON.parse(store.getItem("valorspire.prototype")!);
    stored.auto.loot.repeat = { starshard: 5 };
    store.setItem("valorspire.prototype", JSON.stringify(stored));
    const later = new Save(store);
    later.tickAuto(HOUR);
    const wins = later.auto!.state.battles.filter((b) => b.outcome === "win").length;
    expect(later.materials).toEqual({ starshard: paid + 5 * (wins - paid) });
    later.tickAuto(2 * HOUR);
    expect(new Save(store).materials).toEqual(later.materials);
  });

  it("gives a save from before materials what its cleared floors paid", () => {
    const store = memory();
    const hero = { level: 5, xp: 0, stars: 1, souls: 0 };
    store.setItem("valorspire.prototype", JSON.stringify({ version: "0.0.12-placeholder/0.13.0/3", heroes: { H01: hero, H02: hero, H03: hero, H04: hero }, lineup: ["H01", "H02", "H04", "H03"], formation: "2-2", cleared: [1, 2, 3], gold: 10, shards: 0, auto: null }));
    expect(new Save(store).materials).toEqual({ starshard: 3, hide: 3, ironScrap: 3 });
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

  it("keeps the squad and formation, fights in them, and refuses a wrong or late change", () => {
    const store = memory();
    const save = new Save(store);
    expect([save.lineup, save.formation, save.reserve]).toEqual([["H01", "H02", "H04", "H03"], "2-2", []]);
    expect(save.setLineup(["H03", "H02", "H04", "H01"], "1-3")).toBe(true);
    expect(save.setLineup(["H01", "H01", "H04", "H03"], "2-2")).toBe(false);
    expect(save.setLineup(["H05", "H02", "H04", "H03"], "2-2")).toBe(false);
    expect([new Save(store).lineup, new Save(store).formation]).toEqual([["H03", "H02", "H04", "H01"], "1-3"]);
    expect(fightFloor(1, 1, save.squad, save.formation).result.header.formation).toBe("1-3");
    save.settle(1, "win");
    save.startAuto(1, 5, 1, 0);
    expect(save.auto!.plan.battle.formation).toBe("1-3");
    expect(save.setLineup(["H01", "H02", "H04", "H03"], "2-2")).toBe(false);
  });

  it("only heroes who fight earn experience", () => {
    const hero = { level: 4, xp: 0, stars: 1, souls: 0 };
    const save = new Save(null, { heroes: { H01: hero, H02: hero, H03: hero, H04: hero, H05: hero } });
    expect(save.reserve).toEqual(["H05"]);
    save.setLineup(["H01", "H05", "H04", "H03"], "2-2");
    save.settle(1, "win");
    expect(save.hero("H02").xp).toBe(0);
    expect(save.hero("H05").xp).toBeGreaterThan(0);
  });

  it("keeps the progress of a save from before formations", () => {
    const store = memory();
    const hero = { level: 7, xp: 5, stars: 2, souls: 1 };
    store.setItem("valorspire.prototype", JSON.stringify({ version: "0.0.6-placeholder/0.6.0/3", heroes: { H01: hero, H02: hero, H03: hero, H04: hero }, cleared: [1], gold: 100, auto: null }));
    const save = new Save(store);
    expect([save.hero("H01"), save.gold, save.isCleared(1), save.formation]).toEqual([hero, 100, true, "2-2"]);
    expect(save.squad).toHaveLength(4);
    store.setItem("valorspire.prototype", JSON.stringify({ version: "0.0.6-placeholder/0.7.0/3", heroes: { H01: hero, H02: hero, H03: hero, H04: hero }, lineup: ["H03", "H01", "H02", "H04"], formation: "1-3", cleared: [1], gold: 100, auto: null }));
    expect([new Save(store).lineup, new Save(store).formation]).toEqual([["H03", "H01", "H02", "H04"], "1-3"]);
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
      for (let t = 1000; t < 400_000; t += 700) {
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

  it("earns Name Shards from first clears, also for floors cleared before they existed", () => {
    const save = new Save(null);
    save.settle(1, "loss");
    expect(save.shards).toBe(0);
    expect(save.settle(1, "win").first).toMatchObject({ shards: 3 });
    save.settle(1, "win");
    expect(save.shards).toBe(3);

    const store = memory();
    const hero = { level: 3, xp: 5, stars: 2, souls: 1 };
    store.setItem("valorspire.prototype", JSON.stringify({ version: "0.0.10-placeholder/0.11.0/3", heroes: { H01: hero, H02: hero, H03: hero, H04: hero }, lineup: ["H01", "H02", "H04", "H03"], formation: "1-3", cleared: [1, 2], gold: 90, auto: null }));
    const old = new Save(store);
    expect([old.shards, old.gold, old.formation, old.epicWithin, old.summonCost(10)]).toEqual([6, 90, "1-3", 40, 0]);
    expect(old.hero("H01")).toEqual(hero);
  });

  it("calls heroes: ten free the first time, then paid, and keeps the result", () => {
    const store = memory();
    const save = new Save(store);
    expect(save.summon(1, 1)).toBeNull();
    const { results: first, welcomeGift } = save.summon(10, 7)!;
    expect(first).toHaveLength(10);
    expect(welcomeGift).toBeNull();
    expect(first.some((r) => r.fresh)).toBe(true);
    expect([save.shards, save.summonCost(10)]).toEqual([0, 10]);
    expect(save.summon(10, 8)).toBeNull();
    for (const { heroId, fresh } of first) if (fresh) expect(save.hero(heroId)).toMatchObject({ level: 1, stars: 1 });
    const echoes = first.filter((r) => !r.fresh).length;
    const souls = (s: Save) => [...s.lineup, ...s.reserve].reduce((sum, id) => sum + s.hero(id).souls, 0);
    expect(souls(save)).toBe(echoes);
    save.addTestShards(1);
    expect(save.summon(1, 9)!.results).toHaveLength(1);
    expect(save.shards).toBe(0);

    const again = new Save(store);
    expect([again.reserve, again.epicWithin, souls(again), again.summonCost(10)]).toEqual([save.reserve, save.epicWithin, souls(save), 10]);
    const newcomer = first.find((r) => r.fresh)!.heroId;
    expect(again.setLineup([newcomer, "H02", "H04", "H03"], "2-2")).toBe(true);
  });

  it("gives the welcome gift once, apart from the ten calls, when none is new (GD-R01b)", () => {
    const store = memory();
    const hero = { level: 1, xp: 0, stars: 1, souls: 0 };
    // Seed 18545 calls only Rare and Epic heroes. With every hero but H08 owned, all ten are known.
    const heroes = Object.fromEntries(["H01", "H02", "H03", "H04", "H05", "H06", "H09"].map((id) => [id, hero]));
    store.setItem("valorspire.prototype", JSON.stringify({ version: "0.0.11-placeholder/0.12.0/3", heroes, lineup: ["H01", "H02", "H04", "H03"], formation: "2-2", cleared: [1, 2, 3, 4, 5], gold: 0, shards: 0, auto: null }));
    const save = new Save(store);
    expect(save.summonCost(10)).toBe(0);
    const { results, welcomeGift } = save.summon(10, 18545)!;
    expect(results.some((r) => r.fresh)).toBe(false);
    expect(welcomeGift).toEqual({ heroId: "H08", rarity: "common", fresh: true });
    expect(save.owns("H08")).toBe(true);
    expect(save.epicWithin).toBe(40 - 6);
    const again = new Save(store);
    expect([again.owns("H08"), again.summonCost(10)]).toEqual([true, 10]);
  });

  it("keeps a save from engine 0.14 with its heroes, gear and progress (engine 0.15 adds kits only)", () => {
    const store = memory();
    const hero = { level: 4, xp: 12, stars: 1, souls: 2 };
    const gear = [{ id: 1, line: "shield", rarity: "common", plus: 2, wearer: "H01" }];
    store.setItem("valorspire.prototype", JSON.stringify({ version: "0.0.13-placeholder/0.14.0/3", heroes: { H01: hero, H02: hero, H03: hero, H04: hero, H05: hero }, lineup: ["H01", "H05", "H04", "H03"], formation: "2-2", cleared: [1, 2, 3, 4, 5], gold: 321, shards: 3, pity: 4, wish: "H05", welcomeUsed: true, gear, nextGear: 2, auto: null }));
    const save = new Save(store);
    expect([save.gold, save.shards, save.epicWithin, save.lineup, save.hero("H05")]).toEqual([321, 3, 36, ["H01", "H05", "H04", "H03"], hero]);
    expect(save.worn("H01", "weapon")).toMatchObject({ id: 1, plus: 2 });
  });

  it.each(["0.0.13-placeholder/0.15.0/3", "0.0.13-placeholder/0.16.0/3"])("keeps the progress of a %s save and opens floor 6", (version) => {
    const store = memory();
    const hero = { level: 5, xp: 12, stars: 1, souls: 2 };
    store.setItem("valorspire.prototype", JSON.stringify({ version, heroes: { H01: hero, H02: hero, H03: hero, H04: hero, H05: hero }, lineup: ["H01", "H02", "H04", "H03"], formation: "2-2", cleared: [1, 2, 3, 4, 5], gold: 820, shards: 20, pity: 0, wish: null, welcomeUsed: false, gear: [], nextGear: 1, materials: {}, auto: null }));
    const save = new Save(store);
    expect([save.highestFloor, save.gold, save.hero("H01").level, save.isCleared(6)]).toEqual([5, 820, 5, false]);
    expect(save.firstClear(6)).toMatchObject({ gold: 180, shards: 3, souls: { H02: 1 }, gear: [{ line: "coat" }, { line: "harp" }] });
  });

  it("keeps a batch running across the 0.14 to 0.15 upgrade and pays each battle once (S38-R03)", () => {
    const store = memory();
    const save = new Save(store, { cleared: [1] });
    save.startAuto(1, 10, 3, 0);
    save.tickAuto(60_000);
    const paidBefore = save.auto!.state.battles.length;
    // The same save as engine 0.14 wrote it.
    const old = JSON.parse(store.getItem("valorspire.prototype")!);
    old.version = "0.0.13-placeholder/0.14.0/3";
    old.auto.plan.rules = "0.14.0/3";
    store.setItem("valorspire.prototype", JSON.stringify(old));
    const upgraded = new Save(store);
    expect(upgraded.auto?.state.battles.length).toBe(paidBefore);
    expect(upgraded.autoActive).toBe(true);
    upgraded.tickAuto(HOUR);
    expect(upgraded.auto!.state.stop).toBe("completed");
    expect(upgraded.auto!.state.battles).toHaveLength(10);
    // A batch from rules that are not compatible still ends without a guess.
    old.version = "0.0.12-placeholder/0.13.0/3";
    old.auto.plan.rules = "0.13.0/3";
    store.setItem("valorspire.prototype", JSON.stringify(old));
    expect(new Save(store).auto).toBeNull();
  });

  it("fixes the squad's looks when a battle or a batch starts, and a look never changes the battle", () => {
    const save = new Save(null, { cleared: [1] });
    save.addTestGear([{ line: "shield", rarity: "epic" }], 0);
    const shield = save.gear.find((g) => g.line === "shield")!;
    expect(save.wear(shield.id, "H01")).toBe(true);
    expect(save.looks).toMatchObject({ H01: ["shield-epic"], H02: [] });
    const battle = fightFloor(1, 9, save.squad, save.formation, false, save.looks);
    const kaelen = battle.units.find((u) => u.uid === "A0")!;
    expect(kaelen.look).toMatchObject({ type: "hero", hero: "kaelen", wears: ["shield-epic"] });
    // Taking the shield off later changes neither the started battle nor its result.
    save.takeOff(shield.id);
    expect(kaelen.look).toMatchObject({ wears: ["shield-epic"] });
    expect(Object.isFrozen((kaelen.look as { wears: readonly string[] }).wears)).toBe(true);
    const plain = fightFloor(1, 9, save.squad, save.formation, false, {});
    expect(plain.result.hash).toBe(fightFloor(1, 9, save.squad, save.formation, false, { H01: ["shield-epic"] }).result.hash);
    expect(save.wear(shield.id, "H01")).toBe(true);
    save.startAuto(1, 5, 1, 0);
    expect(save.auto!.looks).toEqual(save.looks);
    expect(batchLooks(save.auto!)).toEqual({ H01: ["shield-epic"], H02: [], H04: [], H03: [] });
    // Moving the shield during a batch is refused, and the batch keeps its looks after a reload.
    expect(save.wear(shield.id, "H02")).toBe(false);
    // Looks made under other appearance rules fall back to the painted art.
    expect(batchLooks({ ...save.auto!, lookRules: 99 })).toEqual({});
    const { lookRules: _old, ...unpinned } = save.auto!;
    expect(batchLooks(unpinned)).toEqual({});
  });

  it("keeps a batch's looks and its whole result across a real reload, with the shield moved after (S40-R02)", () => {
    const begin = (store: Store | null) => {
      const save = new Save(store, { cleared: [1] });
      save.addTestGear([{ line: "shield", rarity: "epic" }], 0);
      const shield = save.gear.find((g) => g.line === "shield")!;
      save.wear(shield.id, "H01");
      save.startAuto(1, 10, 42, 0);
      return save;
    };
    // An open page that settles the batch in one go.
    const held = begin(null);
    held.tickAuto(2 * HOUR);
    // A page that is closed after a minute and opened again later.
    const store = memory();
    const first = begin(store);
    first.tickAuto(60_000);
    const paid = first.auto!.state.battles.length;
    expect(paid).toBeGreaterThan(0);
    expect(first.autoActive).toBe(true);
    const reopened = new Save(store);
    expect(batchLooks(reopened.auto!)).toEqual({ H01: ["shield-epic"], H02: [], H04: [], H03: [] });
    // The battle the watch screen stages after the reload still shows the Epic shield.
    const run = reopened.auto!;
    const staged = stageBattle(run.plan.floor, currentAutoBattle(run.plan, run.state), autoSquad(run.state.heroes), batchLooks(run));
    expect(staged.units.find((u) => u.uid === "A0")!.look).toMatchObject({ hero: "kaelen", wears: ["shield-epic"] });
    reopened.tickAuto(2 * HOUR);
    expect(reopened.auto!.state).toEqual(held.auto!.state);
    expect([reopened.gear, reopened.materials, reopened.gold]).toEqual([held.gear, held.materials, held.gold]);
    // Once the batch is done the shield can move, and the finished batch keeps the look it had.
    const shield = reopened.gear.find((g) => g.line === "shield")!;
    reopened.takeOff(shield.id);
    expect(batchLooks(new Save(store).auto!)).toEqual({ H01: ["shield-epic"], H02: [], H04: [], H03: [] });
    expect(new Save(store).auto!.state).toEqual(held.auto!.state);
  });

  it("only takes an Epic as the wished name", () => {
    const save = new Save(null);
    save.setWish("H01");
    expect(save.wish).toBeNull();
    save.setWish("H05");
    expect(save.wish).toBe("H05");
  });

  it("earns gear from first clears, also for floors cleared before gear existed", () => {
    const save = new Save(null);
    save.settle(1, "win");
    expect(save.gear.map((g) => g.line)).toEqual(["shield", "bow"]);
    save.settle(1, "win");
    expect(save.gear).toHaveLength(2);

    const store = memory();
    const hero = { level: 3, xp: 5, stars: 2, souls: 1 };
    store.setItem("valorspire.prototype", JSON.stringify({ version: "0.0.11-placeholder/0.11.0/3", heroes: { H01: hero, H02: hero, H03: hero, H04: hero, H08: hero }, lineup: ["H08", "H02", "H04", "H03"], formation: "1-3", cleared: [1, 2], gold: 90, shards: 2, pity: 7, wish: null, welcomeUsed: true, auto: null }));
    const old = new Save(store);
    expect(old.gear.map((g) => g.id)).toEqual([1, 2, 3, 4]);
    expect([old.shards, old.epicWithin, old.lineup[0], old.gold]).toEqual([2, 33, "H08", 90]);
    old.wear(1, "H01");
    expect(new Save(store).worn("H01", "weapon")).toMatchObject({ id: 1 });
  });

  it("wears, swaps, enhances and salvages gear", () => {
    const save = new Save(null, { cleared: [1] });
    const plain = fightFloor(1, 1, save.squad).units[0]!.maxHp;
    save.addTestGear([{ line: "shield", rarity: "common" }, { line: "shield", rarity: "epic" }, { line: "plate", rarity: "common" }, { line: "bow", rarity: "rare" }], 60);
    const [a, b, plate, bow] = save.gear.map((g) => g.id) as [number, number, number, number];
    expect(save.squad[0]).not.toHaveProperty("bonus");
    expect(save.wear(bow, "H01")).toBe(false);
    expect(save.wear(plate, "H05")).toBe(false);
    save.wear(a, "H01");
    save.wear(plate, "H01");
    expect(save.bonus("H01")).toEqual({ atk: 5, def: 10, hp: 40 });
    expect(fightFloor(1, 1, save.squad).units[0]!.maxHp).toBe(plain + 40);

    save.wearBest("H01");
    expect([save.worn("H01", "weapon")!.id, save.gear.find((g) => g.id === a)!.wearer]).toEqual([b, null]);
    save.enhance(b);
    expect([save.gold, save.worn("H01", "weapon")!.plus, save.canEnhance(b)]).toEqual([0, 1, false]);
    save.salvage(b);
    expect(save.gear).toHaveLength(4);
    save.salvage(a);
    expect([save.gold, save.gear.length]).toEqual([15, 3]);
    save.takeOff(b);
    expect(save.worn("H01", "weapon")).toBeNull();
  });

  it("brings gear home from repeats once, and keeps the gear of heroes who are away", () => {
    const strong = { level: 12, xp: 0, stars: 1, souls: 0 };
    const start = () => {
      const store = memory();
      const save = new Save(store, { cleared: [1], heroes: { H01: strong, H02: strong, H03: strong, H04: strong, H08: strong } });
      save.addTestGear([{ line: "shield", rarity: "rare" }, { line: "shield", rarity: "common" }], 500);
      save.wear(1, "H01");
      save.startAuto(1, 20, 12345, 0);
      return { store, save };
    };
    const { store, save } = start();
    expect(save.auto!.squad[0]).toMatchObject({ id: "H01", bonus: { atk: 7, def: 7 } });
    expect([save.wear(2, "H01"), save.wear(1, "H08"), save.canEnhance(1)]).toEqual([false, false, false]);
    expect(save.wear(2, "H08")).toBe(true);
    save.tickAuto(60_000);
    const again = new Save(store);
    again.tickAuto(HOUR);
    const whole = start().save;
    whole.tickAuto(HOUR);
    expect(again.auto!.found.length).toBeGreaterThan(0);
    expect(again.auto!.found).toEqual(whole.auto!.found);
    expect(again.gear).toHaveLength(2 + again.auto!.found.length);
    expect(new Set(again.gear.map((g) => g.id)).size).toBe(again.gear.length);
    expect(again.wear(1, "H08")).toBe(true);
  });

  it("Rhea helps on floor 5 only until it is cleared, then joins on the bench once", () => {
    const store = memory();
    const save = new Save(store);
    expect(save.hasGuest(4)).toBe(false);
    expect(save.hasGuest(5)).toBe(true);
    expect(save.owns("H05")).toBe(false);
    expect(save.settle(5, "loss").first).toBeNull();
    expect(save.owns("H05")).toBe(false);
    const win = save.settle(5, "win");
    expect(win.first?.joins).toEqual({ templateId: "H05", level: 4 });
    expect(save.hero("H05")).toEqual({ level: 4, xp: 0, stars: 1, souls: 0 });
    expect(save.reserve).toContain("H05");
    expect(save.hasGuest(5)).toBe(false);
    expect(new Save(store).owns("H05")).toBe(true);
  });

  it("a player who already called Rhea keeps her as she is when floor 5 is cleared", () => {
    const save = new Save(null);
    save.addTestShards(1000);
    // Summoning until she comes, the same as a player who called her before floor 5.
    for (let seed = 1; !save.owns("H05") && seed < 200; seed++) save.summon(10, seed);
    expect(save.owns("H05")).toBe(true);
    const before = save.hero("H05");
    save.settle(5, "win");
    expect(save.hero("H05")).toEqual(before);
  });

  it("a migrated save with Rhea already in the squad fights floor 5 with her alone, keeping her level, stars, souls and gear", () => {
    // A save from the build where Summon opened after floor 3, with Rhea called, geared and in the squad.
    const store = memory();
    const hero = { level: 4, xp: 0, stars: 1, souls: 0 };
    const rhea = { level: 6, xp: 12, stars: 2, souls: 3 };
    store.setItem("valorspire.prototype", JSON.stringify({ version: "0.0.11-placeholder/0.12.0/3", heroes: { H01: hero, H02: hero, H03: hero, H04: hero, H05: rhea }, lineup: ["H01", "H05", "H04", "H03"], formation: "2-2", cleared: [1, 2, 3, 4], gold: 0, shards: 0, auto: null }));
    const save = new Save(store);
    save.wearBest("H05");
    const gear = save.gear.filter((g) => g.wearer === "H05").map((g) => g.id);
    expect(gear.length).toBeGreaterThan(0);
    expect(save.hasGuest(5)).toBe(false);
    expect(save.firstClear(5).joins).toBeUndefined();

    for (const asked of [false, true]) {
      // Even if a caller still asks for the guest, she does not join a second time.
      const battle = fightFloor(5, 1, save.squad, save.formation, asked);
      const rheas = battle.units.filter((u) => u.look.type === "hero" && u.look.hero === "rhea");
      expect(rheas.map((u) => [u.uid, u.guest ?? false, u.level])).toEqual([["A1", false, 6]]);
      expect(battle.result.log.some((e) => e.type === "join")).toBe(false);
      expect([battle.result.header.helperId, battle.result.helper]).toEqual([null, null]);
      expect(save.squad.find((m) => m.templateId === "H05")).toMatchObject({ level: 6, stars: 2, bonus: expect.any(Object) });
    }

    expect(save.settle(5, "win").first?.joins).toBeUndefined();
    expect(save.settle(5, "win").first).toBeNull();
    expect(save.hero("H05")).toMatchObject({ stars: 2, souls: 3 });
    expect(save.hero("H05").level).toBeGreaterThanOrEqual(6);
    expect(save.gear.filter((g) => g.wearer === "H05").map((g) => g.id)).toEqual(gear);
  });

  it("Rhea owned but on the bench still arrives as the floor 5 guest, once", () => {
    const save = new Save(null);
    save.addTestShards(1000);
    for (let seed = 1; !save.owns("H05") && seed < 200; seed++) save.summon(10, seed);
    expect(save.lineup).not.toContain("H05");
    expect(save.hasGuest(5)).toBe(true);
    const battle = fightFloor(5, 1, save.squad, save.formation, save.hasGuest(5));
    expect(battle.units.filter((u) => u.look.type === "hero" && u.look.hero === "rhea").map((u) => u.uid)).toEqual(["H"]);
  });

  it("a migrated save with Rhea in the squad keeps every other hero through a loss, a retry and a repeat", () => {
    const store = memory();
    const hero = (level: number) => ({ level, xp: 0, stars: 1, souls: 0 });
    store.setItem("valorspire.prototype", JSON.stringify({ version: "0.0.11-placeholder/0.12.0/3", heroes: { H01: hero(4), H02: hero(4), H03: hero(4), H04: hero(4), H05: { level: 6, xp: 0, stars: 2, souls: 3 } }, lineup: ["H01", "H05", "H04", "H03"], formation: "2-2", cleared: [1, 2, 3, 4], gold: 0, shards: 0, auto: null }));
    const save = new Save(store);
    expect(save.settle(5, "loss").first).toBeNull();
    expect([save.isCleared(5), save.lineup]).toEqual([false, ["H01", "H05", "H04", "H03"]]);
    const win = save.settle(5, "win").first!;
    expect(win.joins).toBeUndefined();
    expect(save.settle(5, "win").first).toBeNull();
    // Elyra sat on the bench and is still there; the first clear paid each starter one Soul, once.
    expect(save.owns("H02")).toBe(true);
    expect(["H01", "H02", "H03", "H04"].map((id) => save.hero(id).souls)).toEqual([1, 1, 1, 1]);
    expect(save.hero("H05")).toMatchObject({ stars: 2, souls: 3 });
    expect(save.lineup).toEqual(["H01", "H05", "H04", "H03"]);
  });

  it("repeats open only on floors already cleared", () => {
    const save = new Save(null);
    save.startAuto(1, 5, 1, 0);
    expect(save.auto).toBeNull();
    save.settle(1, "loss");
    save.startAuto(1, 5, 1, 0);
    expect(save.auto).toBeNull();
    save.settle(1, "win");
    save.startAuto(1, 5, 1, 0);
    expect(save.auto?.plan.floor).toBe(1);
  });

  it("keeps the progress of a save from the build before floors 4 and 5", () => {
    const store = memory();
    const hero = { level: 3, xp: 5, stars: 1, souls: 1 };
    store.setItem("valorspire.prototype", JSON.stringify({ version: "0.0.11-placeholder/0.12.0/3", heroes: { H01: hero, H02: hero, H03: hero, H04: hero }, lineup: ["H01", "H02", "H04", "H03"], formation: "2-2", cleared: [1, 2, 3], gold: 360, shards: 9, auto: null }));
    const save = new Save(store);
    expect([save.highestFloor, save.gold, save.shards, save.hero("H01")]).toEqual([3, 360, 9, hero]);
  });
});

