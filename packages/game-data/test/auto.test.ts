import { describe, expect, it } from "vitest";
import {
  AUTO_RULES,
  REGROUP_TICKS,
  advanceAuto,
  autoTicks,
  currentAutoBattle,
  estimateAutoSeconds,
  newAutoState,
  placeholderData as d,
  replayAutoBattle,
  requestAutoStop,
  sampleBattleTicks,
  type AutoHero,
  type AutoPlan,
  type AutoState,
} from "@valorspire/game-data";

const LONG = 1_000_000;
const squad = (level: number, xp = 0): AutoHero[] => d.starterSquad.map((m) => ({ id: m.templateId, slot: m.slot, stars: m.stars, level, xp }));
const plan = (floor: number, requested: number, seed = 1): AutoPlan => {
  const f = d.floors[floor - 1]!;
  const battle = { dataVersion: d.dataVersion, heroes: d.heroes, enemies: d.enemies, encounter: f.encounter };
  return { rules: AUTO_RULES, floor, requested, seed, battle, floorXp: f.xp, referenceLevel: f.xpReferenceLevel, regroupTicks: REGROUP_TICKS, typicalTicks: 45 };
};
const run = (p: AutoPlan, heroes: AutoHero[]) => advanceAuto(p, newAutoState(heroes), LONG);

describe("auto repeat", () => {
  it("fights exactly the requested number and adds up battle lengths and pauses", () => {
    const state = run(plan(1, 20), squad(1));
    expect(state.stop).toBe("completed");
    expect(state.battles).toHaveLength(20);
    expect(state.elapsedTicks).toBe(state.battles.reduce((sum, b) => sum + REGROUP_TICKS + b.ticks, 0));
    expect(state.endTick).toBe(state.elapsedTicks);
  });

  it("a battle counts on its last tick and not one tick earlier", () => {
    const p = plan(1, 5);
    const [a, b] = run(p, squad(1)).battles;
    const first = REGROUP_TICKS + a!.ticks;
    const second = first + REGROUP_TICKS + b!.ticks;
    const done = (tick: number) => advanceAuto(p, newAutoState(squad(1)), tick).battles.length;
    expect([done(first - 1), done(first), done(second - 1), done(second)]).toEqual([0, 1, 1, 2]);
    expect([autoTicks(0, 81_600), autoTicks(0, 81_699), autoTicks(0, 81_700)]).toEqual([816, 816, 817]);
  });

  it("gives the same result however often it is checked", () => {
    const p = plan(4, 10, 77);
    const away = run(p, squad(3, 190));
    let watched: AutoState = newAutoState(squad(3, 190));
    for (let tick = 0; watched.stop === null; tick += 7) watched = JSON.parse(JSON.stringify(advanceAuto(p, watched, tick))) as AutoState;
    expect(watched).toEqual(away);
  });

  it("a level gained after battle 5 counts from battle 6 on", () => {
    // 56 XP a battle on floor 2, and level 3 needs 300: 20 + 5 × 56 = 300.
    const p = plan(2, 8);
    const state = run(p, squad(2, 20));
    expect(state.battles.map((b) => b.heroes[0]!.to)).toEqual([2, 2, 2, 2, 3, 3, 3, 3]);
    expect(state.battles[5]!.heroes[0]).toMatchObject({ from: 3, xp: 50 }); // One level over the reference: 10% less.
    const fifthEnd = state.battles.slice(0, 5).reduce((sum, b) => sum + REGROUP_TICKS + b.ticks, 0);
    const maxHp = (tick: number) => currentAutoBattle(p, advanceAuto(p, newAutoState(squad(2, 20)), tick)).allies[0]!.maxHp;
    expect(maxHp(fifthEnd)).toBeGreaterThan(maxHp(fifthEnd - 1));
  });

  it("stops at a defeat in battle 13 of 20, pays the 12 wins and starts no more", () => {
    // A tight time limit makes a slow fight a defeat without anyone falling first.
    const heroes = squad(8);
    const limit = Math.max(...sampleBattleTicks(plan(4, 20), heroes, 60)) - 1;
    const tight = (seed: number): AutoPlan => {
      const p = plan(4, 20, seed);
      return { ...p, battle: { ...p.battle, encounter: { ...p.battle.encounter, timeLimitTicks: limit } } };
    };
    const seed = Array.from({ length: 3000 }, (_, i) => i).find((s) => {
      const state = run(tight(s), heroes);
      return state.stop === "defeat" && state.battles.length === 13;
    });
    expect(seed).toBeDefined();
    const state = run(tight(seed!), heroes);
    expect(state.battles.slice(0, 12).every((b) => b.outcome === "win" && b.fallen.length === 0)).toBe(true);
    expect(state.battles[12]!.outcome).toBe("timeout");
    expect(state.battles.map((b) => b.heroes[0]!.xp)).toEqual([...Array(12).fill(53), 0]);
    // Before battle 13 ends, the estimate matches a batch that will not fail.
    const almost = advanceAuto(tight(seed!), newAutoState(heroes), state.elapsedTicks - 1);
    expect(almost).toMatchObject({ stop: null });
    expect(estimateAutoSeconds(tight(seed!), almost, state.elapsedTicks - 1)).toBeGreaterThan(60);
  });

  it("pays nothing for a defeat in the first battle, unless the batch started while a defeat still paid 15%", () => {
    const state = run(plan(5, 20), squad(1));
    expect(state.stop).toBe("defeat");
    expect(state.battles).toHaveLength(1);
    expect(state.battles[0]!.heroes.map((h) => h.xp)).toEqual([0, 0, 0, 0]);
    const old = run({ ...plan(5, 20), rules: "0.16.0/3" }, squad(1));
    expect(old.battles[0]!.heroes.map((h) => h.xp)).toEqual([90, 90, 90, 90]);
  });

  it("stops after a win in which someone fell", () => {
    const state = run(plan(4, 20, 2), squad(2));
    expect(state.stop).toBe("casualty");
    expect(state.battles.at(-1)!.outcome).toBe("win");
    expect(state.battles.at(-1)!.fallen).toContain("H01");
  });

  it("stops once every hero's reserve is full, not before", () => {
    const heroes = squad(20, 3000).map((h, i) => (i === 0 ? { ...h, xp: 2976 } : h));
    const state = run(plan(5, 20), heroes); // 5% of a repeat is 12 XP here.
    expect(state.stop).toBe("reservesFull");
    expect(state.battles.map((b) => b.heroes[0]!.xp)).toEqual([12, 12]);
    expect(state.battles.map((b) => b.heroes[1]!.xp)).toEqual([0, 0]);
  });

  it("a manual stop still finishes the battle under way, whenever it is settled", () => {
    const p = plan(1, 20);
    const first = 2 * REGROUP_TICKS + run(p, squad(1)).battles[0]!.ticks; // Battle 2 starts here.
    const asked = requestAutoStop(p, newAutoState(squad(1)), first + 5);
    expect(asked).toMatchObject({ stop: null, stopAtTick: first + 5 });
    const ended = advanceAuto(p, asked, LONG);
    expect(ended.stop).toBe("manual");
    expect(ended.battles).toHaveLength(2);
    expect(requestAutoStop(p, ended, LONG)).toEqual(ended);
  });

  it.each([[-1, 1], [0, 1], [1, 1], [REGROUP_TICKS, 1], [REGROUP_TICKS + 1, 2]])("a stop %i ticks from the end of battle 1 counts %i battles, polled before or not", (offset, expected) => {
    const p = plan(1, 20);
    const end = REGROUP_TICKS + run(p, squad(1)).battles[0]!.ticks;
    for (const polled of [false, true]) {
      const before = polled ? advanceAuto(p, newAutoState(squad(1)), end + offset) : newAutoState(squad(1));
      const ended = advanceAuto(p, requestAutoStop(p, before, end + offset), LONG);
      expect(ended).toMatchObject({ stop: "manual" });
      expect(ended.battles).toHaveLength(expected);
    }
  });

  it("ends a batch from older rules without paying for more", () => {
    const p = plan(1, 5);
    const two = run(p, squad(1)).battles.slice(0, 2).reduce((sum, b) => sum + REGROUP_TICKS + b.ticks, 0);
    const state = advanceAuto(p, newAutoState(squad(1)), two);
    const ended = advanceAuto({ ...p, rules: "0.1.0/1" }, state, LONG);
    expect(ended).toEqual({ ...state, stop: "updated", endTick: two });
  });

  it("replays a finished battle exactly", () => {
    const p = plan(1, 10);
    const state = run(p, squad(1));
    for (const i of [0, 4, 9]) expect(replayAutoBattle(p, squad(1), i, state.battles).ticks).toBe(state.battles[i]!.ticks);
  });

  it("the estimate comes from the past only", () => {
    const p = plan(1, 10);
    const other = { ...p, seed: 999 };
    expect(estimateAutoSeconds(p, newAutoState(squad(1)), 20)).toBe(estimateAutoSeconds(other, newAutoState(squad(1)), 20));
    expect(estimateAutoSeconds(p, newAutoState(squad(1)), 0)).toBe(95); // 5 s to gather and 4.5 s to fight, ten times.
    expect(estimateAutoSeconds(p, run(p, squad(1)), LONG)).toBe(0);
    const samples = sampleBattleTicks(p, squad(1));
    expect(samples).toEqual([...samples].sort((a, b) => a - b));
  });
});
