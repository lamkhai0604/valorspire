import { describe, expect, it } from "vitest";
import { runBattle, type BattleEvent, type BattleInput, type BossDef, type BulwarkDef, type HeroKit, type KitAction, type KitEffect, type PoisonDef, type UnitTemplate } from "../src/index.ts";
import { member, normal, stats, unit } from "./fixtures.ts";

const act = (id: string, over: Partial<KitAction> = {}): KitAction => ({ id, name: id, cooldownTicks: 0, energy: 8, target: { pick: "nearest" }, effects: [{ type: "damage", damageType: "physical", scale: { atk: 100 } }], ...over });
const never = (id: string) => act(id, { when: { type: "enemiesAtLeast", count: 99 } });
const hero = (id: string, kit: Partial<HeroKit>, s: Parameters<typeof stats>[0] = {}): UnitTemplate =>
  unit(id, { stats: stats({ hp: 100_000, atk: 100, range: 3, ...s }), kit: { attack: act("ATK"), a: never("A"), b: never("B"), ultimate: never("U"), passive: { id: "P", name: "P", type: "finisher", belowPct: 0, pct: 0 }, talent: { id: "T", name: "T", type: "defence", pct: 0 }, ...kit } });
const fight = (heroes: UnitTemplate[], enemies: UnitTemplate[], ticks: number, over: Partial<BattleInput> = {}) =>
  runBattle({
    seed: 1, dataVersion: "test",
    heroes: Object.fromEntries(heroes.map((t) => [t.id, t])),
    enemies: Object.fromEntries(enemies.map((t) => [t.id, t])),
    squad: heroes.map((h, slot) => member(h.id, slot)),
    encounter: { ...normal(enemies.map((e, slot) => [e.id, slot])), timeLimitTicks: ticks },
    ...over,
  }).log;
const of = <K extends BattleEvent["type"]>(log: BattleEvent[], type: K) => log.filter((e): e is Extract<BattleEvent, { type: K }> => e.type === type);
const idle = (id: string, s: Parameters<typeof stats>[0] = {}) => unit(id, { stats: stats({ hp: 1_000_000, atk: 0, attackIntervalTicks: 600, ...s }) });

describe("poison", () => {
  const spitter = (poison: PoisonDef, cooldownTicks = 500, s: Parameters<typeof stats>[0] = {}) =>
    unit("spitter", {
      damageType: "magic", stats: stats({ hp: 1_000_000, atk: 0, matk: 100, attackIntervalTicks: 10, ...s }),
      skill: { id: "SPIT", name: "Spit", effect: "damage", damageType: "magic", powerPct: 10, cooldownTicks, firstUseTicks: 10, target: "nearest", poison },
      rules: [{ when: [{ type: "skillReady" }], do: { type: "useSkill" } }],
    });
  const five: PoisonDef = { powerPct: 40, everyTicks: 10, ticks: 50 };
  const patient = (effects: KitEffect[] = [], s: Parameters<typeof stats>[0] = {}, kit: Partial<HeroKit> = {}) =>
    hero("p", { attack: act("ATK", { target: { pick: "self" }, effects: effects.length ? effects : [{ type: "fortify", pct: 0, ticks: 1 }] }), ...kit }, { hp: 10_000, attackIntervalTicks: 600, ...s });

  it("bites five times, one interval after the cast and then to the end, for a fixed amount", () => {
    const bites = of(fight([patient()], [spitter(five)], 200), "poison");
    expect(bites.map((b) => [b.t, b.value])).toEqual([20, 30, 40, 50, 60].map((t) => [t, 40]));
  });

  it("is lowered by magic defence and taken by shields", () => {
    expect(of(fight([patient([], { mdef: 100 })], [spitter(five)], 30), "poison")[0]!.value).toBe(20);
    const shielded = of(fight([patient([{ type: "shield", maxHpPct: 50, ticks: 500 }], { attackIntervalTicks: 5 })], [spitter(five)], 30), "poison")[0]!;
    expect(shielded).toMatchObject({ value: 0, absorbed: 40, hp: 10_000 });
  });

  it("starts again instead of stacking", () => {
    const bites = of(fight([patient()], [spitter(five, 30)], 100), "poison");
    expect(new Set(bites.map((b) => b.t)).size).toBe(bites.length);
    expect(new Set(bites.map((b) => b.value))).toEqual(new Set([40]));
  });

  it("is removed by a cleanse with the bites still to come, and the bite due on that tick comes first", () => {
    const log = fight([patient([{ type: "cleanse" }], { attackIntervalTicks: 30 })], [spitter(five)], 200);
    expect(of(log, "remove").map((r) => [r.t, r.status])).toEqual([[30, "poison"]]);
    expect(of(log, "poison").map((b) => b.t)).toEqual([20, 30]);
  });

  it("outlives its caster, and can fell a hero", () => {
    const log = fight([patient([], { hp: 60 }), hero("killer", { attack: act("ATK", { effects: [{ type: "damage", damageType: "physical", scale: { atk: 100 } }] }) }, { atk: 1000, attackIntervalTicks: 15 })], [spitter(five, 500, { hp: 500 }), idle("rest")], 100);
    const deaths = of(log, "death").map((d) => [d.t, d.unit]);
    expect(deaths).toContainEqual([15, "E0-0"]);
    expect(deaths).toContainEqual([30, "A0"]);
  });
});

describe("boss cycle", () => {
  const def: BossDef = { cycleTicks: 120, guard: { ticks: 50, pct: 25 }, blow: { id: "BLOW", name: "Blow", chargeAt: 80, impactAt: 110, powerPct: 200 }, last: { belowPct: 30, attackIntervalTicks: 13, atkPct: 150, blowPct: 300 } };
  const boss = (s: Parameters<typeof stats>[0] = {}) => unit("boss", { stats: stats({ hp: 1_000_000, atk: 100, attackIntervalTicks: 16, ...s }), boss: def });
  const stages = (log: BattleEvent[]) => of(log, "boss").map((e) => [e.t, e.stage, e.until]);

  it("guards, opens, warns for exactly 30 ticks and strikes everyone once, cycle after cycle", () => {
    const log = fight([hero("a", {}), hero("b", {})], [boss()], 240);
    expect(stages(log)).toEqual([[0, "guard", 50], [50, "open", null], [80, "charge", 110], [120, "guard", 170], [170, "open", null], [200, "charge", 230], [240, "guard", 290]]);
    expect(of(log, "skill").map((e) => [e.t, e.dst])).toEqual([[110, "A0"], [110, "A1"], [230, "A0"], [230, "A1"]]);
    const basics = of(log, "attack").filter((e) => e.src === "E0-0").map((e) => e.t);
    expect(basics.some((t) => (t >= 80 && t <= 110) || (t >= 200 && t <= 230))).toBe(false);
  });

  it("cuts physical damage while guarding, and never magic", () => {
    const mean = (log: BattleEvent[], from: number, to: number) => { const v = of(log, "attack").filter((e) => e.src === "A0" && e.t >= from && e.t < to).map((e) => e.value); return v.reduce((a, b) => a + b, 0) / v.length; };
    const sword = fight([hero("a", {}, { attackIntervalTicks: 1, atk: 1000 })], [boss()], 80);
    expect(mean(sword, 1, 50) / mean(sword, 50, 80)).toBeCloseTo(0.75, 1);
    const spell = fight([hero("a", { attack: act("ATK", { effects: [{ type: "damage", damageType: "magic", scale: { matk: 100 } }] }) }, { attackIntervalTicks: 1, matk: 1000 })], [boss()], 80);
    expect(mean(spell, 1, 50) / mean(spell, 50, 80)).toBeCloseTo(1, 1);
  });

  it("refuses a stun while it readies the blow, and a stun before that does not delay it", () => {
    const stunner = hero("a", { attack: act("ATK", { effects: [{ type: "stun", ticks: 20 }] }) }, { attackIntervalTicks: 10 });
    const log = fight([stunner], [boss()], 125);
    expect(of(log, "skill").map((e) => e.t)).toEqual([110]);
    expect(of(log, "attack").filter((e) => e.t <= 110)).toEqual([]);
    // The hero acts before the boss, so its stun on tick 80 still lands; on tick 110 the blow has not fallen yet.
    expect(of(log, "resist").map((e) => e.t)).toEqual([90, 100, 110]);
  });

  it("never lands the blow as a critical hit", () => {
    const log = fight([hero("a", {}, { def: 0 })], [boss({ critPerMille: 1000 })], 120);
    const blow = of(log, "skill")[0]!;
    expect(blow.crit).toBe(false);
    expect(blow.value).toBeLessThanOrEqual(220);
    expect(of(log, "attack").filter((e) => e.src === "E0-0").every((e) => e.crit)).toBe(true);
  });

  it("enters its last stage once, keeps a blow already readied, and then strikes harder and faster", () => {
    const log = fight([hero("a", {}, { atk: 90, attackIntervalTicks: 10 })], [boss({ hp: 1000 })], 130);
    const last = stages(log).filter(([, stage]) => stage === "last");
    expect(last).toHaveLength(1);
    const at = last[0]![0] as number;
    expect(at).toBeGreaterThan(80);
    expect(at).toBeLessThan(110);
    const blow = of(log, "skill")[0]!;
    expect(blow.t).toBe(110);
    expect(blow.value).toBeLessThanOrEqual(220);
  });

  it("does not enter its last stage when the hit that crosses the line also fells it", () => {
    const log = fight([hero("a", {}, { atk: 5000 })], [boss({ hp: 1000 })], 50);
    expect(stages(log)).toEqual([[0, "guard", 50]]);
  });
});

describe("winding passive", () => {
  const tock = (over: Partial<HeroKit> = {}, s: Parameters<typeof stats>[0] = {}) => hero("t", { attack: act("ATK", { energy: 25 }), ultimate: act("U", { energy: 0 }), passive: { id: "P", name: "P", type: "winding", max: 3, atkPct: 100 }, ...over }, s);
  const wind = (log: BattleEvent[]) => of(log, "wind").map((w) => [w.target, w.stacks]);

  it("winds once per blow up to its cap, and the ultimate spends it all", () => {
    const log = fight([tock()], [idle("x")], 50);
    expect(wind(log)).toEqual([["E0-0", 1], ["E0-0", 2], ["E0-0", 3], [null, 0]]);
    const ult = of(log, "skill")[0]!;
    expect(ult.value).toBeGreaterThanOrEqual(360);
    expect(ult.value).toBeLessThanOrEqual(440);
  });

  it("runs down when the enemy falls, also by an ally's hand", () => {
    const ally = hero("ally", {}, { atk: 1000, attackIntervalTicks: 25 });
    const log = fight([tock(), ally], [idle("x", { hp: 900 }), idle("y")], 30);
    expect(wind(log)).toEqual([["E0-0", 1], ["E0-0", 2], [null, 0], ["E0-1", 1]]);
  });

  it("starts anew on another enemy, and the ultimate gains nothing from turns meant for someone else", () => {
    const log = fight([tock({ a: act("A", { cooldownTicks: 20, energy: 25, target: { pick: "highestAtk" } }) })], [idle("x"), idle("y", { atk: 1 })], 40);
    expect(wind(log).slice(0, 4)).toEqual([["E0-1", 1], [null, 0], ["E0-0", 1], [null, 0]]);
    const spare = fight([tock({ attack: act("ATK", { energy: 25, target: { pick: "highestAtk" } }) })], [idle("x"), idle("y", { atk: 1 })], 50);
    expect(of(spare, "skill")[0]).toMatchObject({ dst: "E0-0" });
    expect(of(spare, "skill")[0]!.value).toBeLessThanOrEqual(110);
  });

  it("counts a blow that a shield took whole", () => {
    const warded = hero("w", {});
    const log = fight([tock()], [{ ...warded, id: "x", stats: stats({ hp: 1000, atk: 0, attackIntervalTicks: 5 }), kit: { ...warded.kit!, attack: act("S", { target: { pick: "self" }, effects: [{ type: "shield", maxHpPct: 100, ticks: 100 }] }) } }], 12);
    expect(of(log, "attack")[0]).toMatchObject({ value: 0 });
    expect(wind(log)).toEqual([["E0-0", 1]]);
  });
});

describe("monster shield", () => {
  const def: BulwarkDef = { id: "WALL", name: "Wall", maxHpPct: 15, ticks: 50, warnTicks: 10, cooldownTicks: 120, firstUseTicks: 40 };
  const guard = (s: Parameters<typeof stats>[0] = {}, bulwark = def) => unit("guard", { stats: stats({ hp: 1_000_000, atk: 0, attackIntervalTicks: 600, ...s }), bulwark });

  it("is announced, stands on the tick it named, and comes back after its cooldown", () => {
    const log = fight([hero("a", {})], [guard()], 170);
    expect(of(log, "ready").map((e) => [e.t, e.until])).toEqual([[30, 40], [150, 160]]);
    expect(of(log, "shield").map((e) => [e.t, e.value, e.total, e.until])).toEqual([[40, 150_000, 150_000, 90], [160, 150_000, 150_000, 210]]);
  });

  it("never adds to itself, also when it lasts until the next one", () => {
    const log = fight([hero("a", {}, { atk: 1, attackIntervalTicks: 600 })], [guard({}, { ...def, ticks: 20, cooldownTicks: 20, warnTicks: 5, firstUseTicks: 10 })], 60);
    expect(of(log, "shield").every((e) => e.total === 150_000)).toBe(true);
  });

  it("can be dispelled, and does not come from a fallen monster", () => {
    const breaker = hero("a", { attack: act("ATK", { effects: [{ type: "dispel" }] }) }, { attackIntervalTicks: 10 });
    expect(of(fight([breaker], [guard()], 60), "remove").map((e) => [e.t, e.status])).toEqual([[50, "shield"]]);
    const killer = hero("a", {}, { atk: 5000, attackIntervalTicks: 35 });
    expect(of(fight([killer], [guard({ hp: 1000 }), idle("b")], 60), "shield")).toEqual([]);
  });
});
