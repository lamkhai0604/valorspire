import { describe, expect, it } from "vitest";
import { runBattle, type BattleEvent, type BattleInput, type HeroKit, type KitAction, type KitPassive, type KitTalent, type UnitTemplate } from "../src/index.ts";
import { T, member, normal, stats, unit } from "./fixtures.ts";

const NONE_PASSIVE: KitPassive = { id: "P", name: "P", type: "finisher", belowPct: 0, pct: 0 };
const NONE_TALENT: KitTalent = { id: "T", name: "T", type: "defence", pct: 0 };
const poke: KitAction = { id: "ATK", name: "Poke", cooldownTicks: 0, energy: 8, target: { pick: "nearest" }, effects: [{ type: "damage", damageType: "physical", scale: { atk: 100 } }] };
/** Never usable, so a test only sees the parts it sets. */
const never = (id: string): KitAction => ({ ...poke, id, when: { type: "enemiesAtLeast", count: 99 } });
const kit = (over: Partial<HeroKit>): HeroKit => ({ attack: poke, a: never("A"), b: never("B"), ultimate: never("U"), passive: NONE_PASSIVE, talent: NONE_TALENT, ...over });
const hero = (id: string, over: Partial<HeroKit>, s: Parameters<typeof stats>[0] = {}): UnitTemplate => unit(id, { stats: stats({ hp: 1000, atk: 100, range: 3, ...s }), kit: kit(over) });

const fight = (heroes: UnitTemplate[], enemies: UnitTemplate[], ticks: number, over: Partial<BattleInput> = {}) =>
  runBattle({
    seed: 1, dataVersion: "test",
    heroes: Object.fromEntries([...Object.values(T), ...heroes].map((t) => [t.id, t])),
    enemies: Object.fromEntries([...Object.values(T), ...enemies].map((t) => [t.id, t])),
    squad: heroes.map((h, slot) => member(h.id, slot)),
    encounter: { ...normal(enemies.map((e, slot) => [e.id, slot])), timeLimitTicks: ticks },
    ...over,
  });
const of = <K extends BattleEvent["type"]>(log: BattleEvent[], type: K) => log.filter((e): e is Extract<BattleEvent, { type: K }> => e.type === type);
const dummy = (id: string, s: Parameters<typeof stats>[0] = {}) => unit(id, { stats: stats({ hp: 100_000, atk: 0, attackIntervalTicks: 10, ...s }) });
const near = (value: number, raw: number) => {
  expect(value).toBeGreaterThanOrEqual(Math.floor(raw * 0.9));
  expect(value).toBeLessThanOrEqual(Math.ceil(raw * 1.1));
};

describe("hero kits: energy and order", () => {
  const nova: KitAction = { ...poke, id: "U", energy: 0, effects: [{ type: "damage", damageType: "physical", scale: { atk: 150 } }], target: { pick: "allEnemies" } };

  it("charges once per action, whatever the number of targets, and spends 100 on the ultimate", () => {
    const area: KitAction = { ...poke, id: "A", cooldownTicks: 1000, energy: 12, target: { pick: "allEnemies" } };
    const { log } = fight([hero("h", { a: area, ultimate: nova })], [dummy("x"), dummy("y"), dummy("z")], 160);
    const casts = of(log, "cast");
    expect(casts.slice(0, 13).map((c) => [c.slot, c.energy])).toEqual([["a", 12], ...Array.from({ length: 11 }, (_, i) => ["attack", 20 + 8 * i]), ["ultimate", 0]]);
    expect(casts[13]).toMatchObject({ slot: "attack", energy: 8 });
  });

  it("caps at 100 and keeps it while the ultimate has no reason to be used", () => {
    const { log } = fight([hero("h", { ultimate: never("U") })], [dummy("x")], 200);
    expect(of(log, "cast").at(-1)).toMatchObject({ slot: "attack", energy: 100 });
  });

  it("starts with both skills ready, prefers A, and counts cooldowns from use", () => {
    const a: KitAction = { ...poke, id: "A", cooldownTicks: 30 };
    const b: KitAction = { ...poke, id: "B", cooldownTicks: 50 };
    const { log } = fight([hero("h", { a, b })], [dummy("x")], 80);
    expect(of(log, "cast").map((c) => c.slot)).toEqual(["a", "b", "attack", "a", "attack", "attack", "a", "b"]);
  });
});

describe("hero kits: damage", () => {
  it("adds attack and defence, and the defence talent counts once", () => {
    const { log } = fight([hero("h", { attack: { ...poke, effects: [{ type: "damage", damageType: "physical", scale: { atk: 80, def: 30 } }] }, talent: { ...NONE_TALENT, type: "defence", pct: 25 } }, { atk: 80, def: 80 })], [dummy("x")], 10);
    near(of(log, "attack")[0]!.value, 94);
  });

  it("a mark raises the hit that comes with it, and ends on time", () => {
    const { log } = fight([hero("h", { a: { ...poke, id: "A", cooldownTicks: 1000, effects: [{ type: "mark", pct: 20, ticks: 25 }, { type: "damage", damageType: "physical", scale: { atk: 180 } }] } })], [dummy("x")], 40);
    near(of(log, "skill")[0]!.value, 216);
    const [second, third, fourth] = of(log, "attack").filter((e) => e.src === "A0").map((e) => e.value);
    near(second!, 120);
    near(third!, 120);
    near(fourth!, 100);
  });

  it("uses the stronger numbers against a single enemy", () => {
    const a: KitAction = { ...poke, id: "A", cooldownTicks: 1000, target: { pick: "allEnemies" }, effects: [{ type: "damage", damageType: "magic", scale: { matk: 150 }, solo: { matk: 220 } }] };
    near(of(fight([hero("h", { a }, { matk: 100 })], [dummy("x")], 10).log, "skill")[0]!.value, 220);
    for (const e of of(fight([hero("h", { a }, { matk: 100 })], [dummy("x"), dummy("y")], 10).log, "skill")) near(e.value, 150);
  });
});

describe("hero kits: control", () => {
  it("a stunned enemy loses its action and does not get it back", () => {
    const a: KitAction = { ...poke, id: "A", cooldownTicks: 1000, effects: [{ type: "stun", ticks: 15 }] };
    const { log } = fight([hero("h", { a })], [dummy("x", { atk: 5 })], 60);
    expect(of(log, "status")).toMatchObject([{ status: "stun", until: 25 }]);
    expect(of(log, "attack").filter((e) => e.src === "E0-0").map((e) => e.t)).toEqual([30, 40, 50, 60]);
  });

  it("a taunt pulls rear hunters off the healer, until the taunter falls", () => {
    const shout: KitAction = { ...poke, id: "B", cooldownTicks: 1000, target: { pick: "allEnemies" }, when: { type: "tauntUseful" }, effects: [{ type: "taunt", ticks: 500 }] };
    const hunter = { ...T.assassin, id: "hunter", stats: stats({ hp: 100_000, atk: 100, attackIntervalTicks: 11 }) };
    const { log } = fight([hero("tank", { b: shout }, { hp: 250 }), hero("soft", {})], [hunter], 60, { formation: "1-3" });
    expect(of(log, "attack").filter((e) => e.src === "E0-0").map((e) => e.dst)).toEqual(["A0", "A0", "A0", "A1", "A1"]);
  });
});

describe("hero kits: shields and guarding", () => {
  const oath: KitAction = { ...poke, id: "U", cooldownTicks: 1000, target: { pick: "allAllies" }, effects: [{ type: "shield", maxHpPct: 20, ticks: 60 }, { type: "guard", pct: 20, ticks: 60 }] };

  it("a 350 hit on a 200 shield costs the ally 120 and the guardian 30, whose own shield takes it", () => {
    // Exact numbers: an enemy whose spread roll is fixed by trying seeds until the hit is 350.
    const enemy = { ...T.assassin, id: "hunter", stats: stats({ hp: 100_000, atk: 350, attackIntervalTicks: 15 }) };
    let seen = false;
    for (let seed = 0; seed < 400 && !seen; seed++) {
      const { log } = fight([hero("tank", { a: oath }), hero("soft", {})], [enemy], 15, { seed, formation: "1-3" });
      const hit = of(log, "attack").find((e) => e.src === "E0-0")!;
      const moved = of(log, "transfer")[0]!;
      if (hit.absorbed! + hit.value + (moved.value + (moved.absorbed ?? 0)) !== 350) continue;
      seen = true;
      expect(hit).toMatchObject({ dst: "A1", absorbed: 200, value: 120, hp: 880 });
      expect(moved).toMatchObject({ from: "A1", dst: "A0", value: 0, absorbed: 30, hp: 1000 });
    }
    expect(seen).toBe(true);
  });

  it("the same skill keeps the larger shield; time runs out on its own tick", () => {
    const a: KitAction = { ...oath, id: "A", cooldownTicks: 20, effects: [{ type: "shield", maxHpPct: 10, ticks: 25 }] };
    const { log } = fight([hero("tank", { a })], [dummy("x")], 40);
    expect(of(log, "shield").map((e) => [e.t, e.total, e.until])).toEqual([[10, 100, 35], [30, 100, 55]]);
  });

  it("shields a badly hurt ally after damage, once per cooldown, without using an action", () => {
    const passive: KitPassive = { id: "P", name: "Line", type: "lastLine", belowPct: 35, maxHpPct: 12, ticks: 50, cooldownTicks: 180 };
    const enemy = { ...T.assassin, id: "hunter", stats: stats({ hp: 100_000, atk: 300, attackIntervalTicks: 10 }) };
    const { log } = fight([hero("tank", { passive }), hero("soft", {})], [enemy], 30, { formation: "1-3" });
    const shields = of(log, "shield");
    expect(shields).toHaveLength(1);
    expect(shields[0]).toMatchObject({ dst: "A1", value: 120, skill: "P" });
    const before = of(log, "attack").filter((e) => e.dst === "A1" && e.t <= shields[0]!.t).at(-1)!;
    expect(before.hp).toBeLessThan(350);
    expect(of(log, "cast").filter((c) => c.src === "A0")).toHaveLength(3);
  });
});

describe("hero kits: healing", () => {
  const mend: KitAction = { ...poke, id: "A", cooldownTicks: 40, energy: 12, target: { pick: "lowestHpAlly", belowPct: 80 }, effects: [{ type: "heal", matkPct: 150 }] };
  const echo: KitAction = { ...poke, id: "U", energy: 0, target: { pick: "allAllies" }, when: { type: "rescue", twoPct: 70, onePct: 30 }, effects: [{ type: "cleanse" }, { type: "heal", matkPct: 140 }] };
  const healing: KitTalent = { id: "T", name: "T", type: "healing", pct: 10 };
  /** Strikes once, early, for a share of health the test chooses. */
  const striker = (atk: number) => unit("striker", { stats: stats({ hp: 100_000, atk, attackIntervalTicks: 5 }) });

  it("heals for magic, the talent and no more than what is missing", () => {
    const { log } = fight([hero("mira", { a: mend, talent: healing }, { matk: 100, attackIntervalTicks: 11 })], [striker(150)], 11);
    expect(of(log, "heal")[0]).toMatchObject({ skill: "A" });
    expect(of(log, "heal")[0]!.value + of(log, "heal")[0]!.overheal).toBe(165);
  });

  it("holds a full meter while the squad is healthy, and rescues when two allies are hurt", () => {
    const quick = { ...poke, energy: 50 };
    const healthy = fight([hero("mira", { attack: quick, ultimate: echo }, { matk: 100 })], [dummy("x")], 80);
    expect(of(healthy.log, "cast").every((c) => c.slot === "attack")).toBe(true);
    const bomber = unit("quake", { stats: stats({ hp: 100_000, attackIntervalTicks: 24, matk: 400 }), skill: { id: "q", name: "q", effect: "aoeDamage", damageType: "magic", powerPct: 100, cooldownTicks: 1, target: "nearest" }, rules: [{ when: [{ type: "skillReady" }], do: { type: "useSkill" } }] });
    const hurt = fight([hero("mira", { attack: quick, ultimate: echo }, { matk: 100 }), hero("b", {})], [bomber], 30);
    expect(of(hurt.log, "cast").filter((c) => c.src === "A0").map((c) => c.slot)).toEqual(["attack", "attack", "ultimate"]);
    expect(of(hurt.log, "heal").map((e) => e.dst)).toEqual(["A0", "A1"]);
  });

  it("uses Mend first when it alone brings a single ally back to safety", () => {
    const quick = { ...poke, energy: 50 };
    // One ally is taken to about 25% just before the healer's third action.
    const hunter = { ...T.assassin, id: "hunter", stats: stats({ hp: 100_000, atk: 750, attackIntervalTicks: 24 }) };
    const run = (matk: number) => of(fight([hero("mira", { attack: quick, a: mend, ultimate: echo }, { matk }), hero("b", {})], [hunter], 30, { formation: "1-3" }).log, "cast").filter((c) => c.src === "A0").map((c) => c.slot);
    expect(run(400)).toEqual(["attack", "attack", "a"]);
    expect(run(100)).toEqual(["attack", "attack", "ultimate"]);
  });
});

describe("hero kits: speed, guarding and striking back", () => {
  const acts = (log: BattleEvent[], src: string) => log.filter((e) => (e.type === "cast" || e.type === "attack") && e.src === src).map((e) => e.t);
  const tempo = (pct: number): KitAction => ({ ...poke, id: "A", cooldownTicks: 1000, effects: [{ type: "tempo", pct, ticks: 400 }] });

  it("speed keeps the fraction, so 15% faster is 15% more actions over time", () => {
    const { log } = fight([hero("h", { a: tempo(15) }), hero("friend", {})], [dummy("x")], 410);
    // The first action, at tick 10, starts the effect. 400 ticks at 115 make 46 actions instead of 40.
    expect(new Set(acts(log, "A1").filter((t) => t > 10 && t <= 410)).size).toBe(46);
    // The enemy's own first action was due at tick 10 as well, and slips to 11.
    expect(acts(log, "E0-0").slice(0, 3)).toEqual([11, 22, 34]);
    expect(acts(log, "E0-0").filter((t) => t <= 410)).toHaveLength(35);
    expect(of(log, "status").map((e) => [e.dst, e.status])).toEqual([["A0", "haste"], ["A1", "haste"], ["E0-0", "slow"]]);
  });

  it("a speed change of zero changes nothing", () => {
    const plain = fight([hero("h", { a: { ...tempo(0), effects: [{ type: "fortify", pct: 0, ticks: 1 }] } })], [dummy("x")], 300);
    const zero = fight([hero("h", { a: tempo(0) })], [dummy("x")], 300);
    expect(acts(zero.log, "A0")).toEqual(acts(plain.log, "A0"));
  });

  it("fortify belongs to the caster, once, and lowers what it takes", () => {
    const b: KitAction = { ...poke, id: "B", cooldownTicks: 1000, target: { pick: "nearestRank" }, effects: [{ type: "damage", damageType: "physical", scale: { atk: 1 } }, { type: "fortify", pct: 50, ticks: 30 }] };
    const { log } = fight([hero("h", { b })], [dummy("x", { atk: 200, attackIntervalTicks: 11 }), dummy("y")], 60);
    expect(of(log, "status").map((e) => [e.dst, e.status])).toEqual([["A0", "fortify"]]);
    const taken = of(log, "attack").filter((e) => e.src === "E0-0").map((e) => e.value);
    near(taken[0]!, 100);
    near(taken.at(-1)!, 200);
  });

  it("nearestRank reaches the front rank and nobody behind it", () => {
    const a: KitAction = { ...poke, id: "A", cooldownTicks: 1000, target: { pick: "nearestRank" } };
    const enemies = Object.fromEntries([dummy("x")].map((t) => [t.id, t]));
    const { log } = fight([hero("h", { a })], [dummy("x")], 10, { enemies, encounter: { ...normal([["x", 0], ["x", 1], ["x", 4]]), timeLimitTicks: 10 } });
    expect(of(log, "skill").map((e) => e.dst)).toEqual(["E0-0", "E0-1"]);
  });

  it("a last stand shields once per battle, below its limit", () => {
    const passive: KitPassive = { id: "P", name: "P", type: "lastStand", belowPct: 40, maxHpPct: 12, ticks: 50 };
    const { log } = fight([hero("h", { passive })], [dummy("x", { atk: 130 })], 90);
    expect(of(log, "shield")).toHaveLength(1);
    expect(of(log, "shield")[0]).toMatchObject({ src: "A0", dst: "A0", value: 120 });
  });

  it("strikes back only while shielded, only at close range, and not more often than allowed", () => {
    const passive: KitPassive = { id: "P-P", name: "P", type: "counter", defPct: 50, cooldownTicks: 25 };
    const a: KitAction = { ...poke, id: "A", cooldownTicks: 1000, target: { pick: "self" }, effects: [{ type: "shield", maxHpPct: 100, ticks: 60 }] };
    const run = (range: number) => of(fight([hero("h", { a, passive }, { def: 100 })], [dummy("x", { atk: 10, range })], 120).log, "skill").filter((e) => e.skill === "P-P");
    // The shield stands from tick 10 to 69, and blows land every 10 ticks.
    expect(run(1).map((e) => e.t)).toEqual([10, 40]);
    near(run(1)[0]!.value, 50);
    expect(run(3)).toHaveLength(0);
  });

  it("a sturdy hero gets more from every shield", () => {
    const a: KitAction = { ...poke, id: "A", cooldownTicks: 1000, target: { pick: "self" }, effects: [{ type: "shield", maxHpPct: 10, ticks: 60 }] };
    expect(of(fight([hero("h", { a, talent: { id: "T", name: "T", type: "sturdyShield", pct: 15 } })], [dummy("x")], 10).log, "shield")[0]!.value).toBe(115);
  });
});

describe("hero kits: quarry and chill", () => {
  const hit = (atk: number) => ({ type: "damage", damageType: "physical", scale: { atk } }) as const;
  const enemies = (list: UnitTemplate[]) => Object.fromEntries(list.map((t) => [t.id, t]));
  const field = (heroes: UnitTemplate[], placed: Array<[UnitTemplate, number]>, ticks: number) =>
    fight(heroes, [placed[0]![0]], ticks, { enemies: enemies(placed.map(([t]) => t)), encounter: { ...normal(placed.map(([t, slot]) => [t.id, slot])), timeLimitTicks: ticks } }).log;

  const mark: KitAction = { ...poke, id: "A", cooldownTicks: 80, target: { pick: "rearMostHurt" }, effects: [hit(110), { type: "quarry", ticks: 50 }] };
  const flank: KitAction = { ...poke, id: "B", cooldownTicks: 20, target: { pick: "nearest", preferQuarry: true }, effects: [{ ...hit(100), quarry: { atk: 150 } }] };
  const cut: KitPassive = { id: "P-P", name: "P", type: "secondCut", atkPct: 40 };

  it("a melee hunter marks the rear, then strikes the same target harder, with one extra cut per mark", () => {
    const log = field([hero("h", { a: mark, b: flank, passive: cut }, { range: 1 })], [[dummy("x"), 0], [dummy("y"), 4]], 80);
    expect(of(log, "status")[0]).toMatchObject({ dst: "E0-4", status: "quarry", until: 60 });
    const b = of(log, "skill").filter((e) => e.skill === "B");
    // The mark holds before tick 60; the attack at 60 finds nobody marked.
    expect(b.map((e) => [e.t, e.dst])).toEqual([[20, "E0-4"], [40, "E0-4"], [60, "E0-0"], [80, "E0-0"]]);
    near(b[0]!.value, 150);
    near(b[2]!.value, 100);
    const extra = of(log, "skill").filter((e) => e.skill === "P-P");
    expect(extra.map((e) => [e.t, e.dst])).toEqual([[20, "E0-4"]]);
    near(extra[0]!.value, 40);
    // No energy for the extra cut: A and B give 8 each here.
    expect(of(log, "cast")[1]!.energy).toBe(16);
  });

  it("someone else's quarry means nothing, and the hunter takes less only from its own", () => {
    const talent: KitTalent = { id: "T", name: "T", type: "wary", pct: 50 };
    const other = hero("o", { b: flank });
    const log = field([hero("h", { a: mark, talent }), other], [[dummy("x", { atk: 100, attackIntervalTicks: 11 }), 0]], 80);
    near(of(log, "skill").find((e) => e.src === "A1" && e.skill === "B")!.value, 100);
    const taken = of(log, "attack").filter((e) => e.dst === "A0");
    near(taken.find((e) => e.t < 60)!.value, 50);
    near(taken.find((e) => e.t >= 60)!.value, 100);
  });

  it("an execution hits harder below its limit, judged before the blow", () => {
    const b: KitAction = { ...poke, id: "B", cooldownTicks: 10, target: { pick: "mostHurt" }, effects: [{ ...hit(200), wounded: { belowPct: 50, scale: { atk: 300 } } }] };
    const blows = of(field([hero("h", { b })], [[dummy("x", { hp: 700 }), 0]], 40), "skill");
    expect(blows[0]!.hp).toBeGreaterThan(350);
    near(blows[0]!.value, 200);
    near(blows[1]!.value, 200);
    near(blows[2]!.value, 300);
  });

  const frost: KitPassive = { id: "P-P", name: "P", type: "frostBud", stunTicks: 10, cooldownTicks: 60 };
  const chilling = (over: Partial<KitAction> = {}): KitAction => ({ ...poke, id: "A", cooldownTicks: 10, effects: [hit(100), { type: "chill", ticks: 50 }], ...over });

  it("a second chill freezes, and the same target cannot be frozen again too soon", () => {
    const log = field([hero("h", { a: chilling(), passive: frost })], [[dummy("x"), 0]], 100);
    const stuns = of(log, "status").filter((e) => e.status === "stun");
    // Chill at 10, freeze at 20, chill again from 30 on, and the next freeze once 60 ticks have passed.
    expect(stuns.map((e) => [e.t, e.until])).toEqual([[20, 30], [80, 90]]);
    expect(of(log, "remove").map((e) => [e.t, e.status])).toEqual([[20, "chill"], [80, "chill"]]);
  });

  it("the chilled bonus looks at the target before the new chill", () => {
    const talent: KitTalent = { id: "T", name: "T", type: "chilled", pct: 100 };
    const blows = of(field([hero("h", { a: chilling({ cooldownTicks: 20 }), attack: { ...poke, target: { pick: "mostChilled" } }, talent })], [[dummy("x"), 0], [dummy("y"), 1]], 20), "skill");
    near(blows[0]!.value, 100);
    const after = of(field([hero("h", { a: chilling({ cooldownTicks: 1000, target: { pick: "rearMostHurt" } }), attack: { ...poke, target: { pick: "mostChilled" } }, talent })], [[dummy("x"), 0], [dummy("y"), 4]], 20), "attack").filter((e) => e.src === "A0");
    expect(after[0]).toMatchObject({ dst: "E0-4" });
    near(after[0]!.value, 200);
  });
});
