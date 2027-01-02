/**
 * Tower Auto Repeat (ai-workspace valorspire/Plan/AUTO-REPEAT-v0.1.md).
 *
 * Battles are worked out one at a time, only once they are due. The state after
 * battle N depends only on the plan and N, never on when or how often it is
 * asked for, so watching, being away and reconnecting all give the same result.
 */
import { ENGINE_VERSION, TICKS_PER_SECOND, cyrb53, runBattle, type BattleInput, type BattleResult, type Outcome, type SquadMember, type StatBonus } from "@valorspire/sim";
import { gainXp, reserveFull, towerXp, xpEfficiencyPct, type HeroXp } from "./xp.ts";

/**
 * The code a running batch depends on. Raise the last part when experience or
 * stop rules change, so an old batch is never continued under new rules.
 */
export const AUTO_RULES = `${ENGINE_VERSION}/4`;

/** The squad gathers for 5 seconds before every repeat. PROVISIONAL; without it, low floors gave the most experience per minute. */
export const REGROUP_TICKS = 5 * TICKS_PER_SECOND;

export const AUTO_BATCH_SIZES = [1, 5, 10, 20] as const;

export interface AutoHero extends HeroXp {
  /** Key of this hero's template in `battle.heroes`. */
  id: string;
  slot: number;
  stars: number;
  /** Gear worn when the batch started. It cannot change until the batch ends. */
  bonus?: StatBonus;
}

/** Everything fixed when the batch starts. It never reads live game data again. */
export interface AutoPlan {
  /** AUTO_RULES when the batch started. */
  rules: string;
  floor: number;
  requested: number;
  seed: number;
  battle: Omit<BattleInput, "seed" | "squad">;
  floorXp: number;
  referenceLevel: number;
  /** Pause before every battle. */
  regroupTicks: number;
  /** Usual length of one battle for this squad, without the pause, for estimates only. */
  typicalTicks: number;
}

export type AutoStop = "completed" | "defeat" | "casualty" | "reservesFull" | "manual" | "updated";

export interface AutoBattle {
  outcome: Outcome;
  ticks: number;
  heroes: Array<{ id: string; xp: number; from: number; to: number }>;
  fallen: string[];
}

export interface AutoState {
  heroes: AutoHero[];
  battles: AutoBattle[];
  /** Tick at which the last finished battle ended, pauses included. */
  elapsedTicks: number;
  /** When the player asked to stop. The battle under way at that moment still counts. */
  stopAtTick: number | null;
  stop: AutoStop | null;
  /** Tick at which the batch ended and the squad came home. */
  endTick: number | null;
}

export const newAutoState = (heroes: readonly AutoHero[]): AutoState => ({
  heroes: heroes.map((h) => ({ ...h })),
  battles: [],
  elapsedTicks: 0,
  stopAtTick: null,
  stop: null,
  endTick: null,
});

/** Tick at which the battle after the finished ones starts. */
export const nextBattleTick = (plan: AutoPlan, state: AutoState): number => state.elapsedTicks + plan.regroupTicks;

const seedFor = (key: string): number => parseInt(cyrb53(key).slice(-8), 16);

/** The battle now under way. PRIVATE: its result must not reach the player before it is due. */
export function currentAutoBattle(plan: AutoPlan, state: AutoState): BattleResult {
  return fight(plan, state.heroes, seedFor(`auto:${plan.seed}:${state.battles.length}`));
}

/** The heroes as a battle takes them. */
export const autoSquad = (heroes: readonly AutoHero[]): SquadMember[] =>
  heroes.map(({ id, slot, level, stars, bonus }) => ({ templateId: id, slot, level, stars, ...(bonus ? { bonus } : {}) }));

function fight(plan: Pick<AutoPlan, "battle">, heroes: readonly AutoHero[], seed: number): BattleResult {
  return runBattle({ ...plan.battle, seed, squad: autoSquad(heroes) });
}

/** Replays a finished battle from the levels the squad had at the time. */
export function replayAutoBattle(plan: AutoPlan, start: readonly AutoHero[], index: number, battles: readonly AutoBattle[]): BattleResult {
  const levels = new Map(battles[index]!.heroes.map((h) => [h.id, h.from]));
  return fight(plan, start.map((h) => ({ ...h, level: levels.get(h.id)! })), seedFor(`auto:${plan.seed}:${index}`));
}

/** Until rules 4 a defeat paid 15%. A batch that started under them keeps that promise. */
const lossXp = (plan: AutoPlan, level: number): number => Math.floor((plan.floorXp * 15 * xpEfficiencyPct(level, plan.referenceLevel) + 5_000) / 10_000);

function finishBattle(plan: AutoPlan, state: AutoState, result: BattleResult): AutoState {
  const share = result.outcome === "win" ? "repeatClear" : "loss";
  const xp = (level: number) => (share === "loss" && plan.rules.endsWith("/3") ? lossXp(plan, level) : towerXp(plan.floorXp, share, level, plan.referenceLevel));
  const gains = state.heroes.map((h) => ({ hero: h, next: gainXp(h, xp(h.level), h.stars) }));
  const heroes = gains.map(({ hero, next }) => ({ ...hero, level: next.level, xp: next.xp }));
  const battles = [
    ...state.battles,
    {
      outcome: result.outcome,
      ticks: result.ticks,
      heroes: gains.map(({ hero, next }) => ({ id: hero.id, xp: next.credited, from: hero.level, to: next.level })),
      fallen: result.fallenHeroIds,
    },
  ];
  const elapsedTicks = nextBattleTick(plan, state) + result.ticks;
  let stop: AutoStop | null = null;
  if (result.outcome !== "win") stop = "defeat";
  else if (result.fallenHeroIds.length > 0) stop = "casualty";
  else if (battles.length >= plan.requested) stop = "completed";
  else if (heroes.every((h) => reserveFull(h, h.stars))) stop = "reservesFull";
  else if (state.stopAtTick !== null) stop = "manual";
  return { ...state, heroes, battles, elapsedTicks, stop, endTick: stop === null ? null : elapsedTicks };
}

/**
 * Settles every battle that has ended by `nowTick`, in order. A batch started
 * under other rules ends after its last paid battle, because its next one can
 * no longer be worked out as promised.
 */
/**
 * Earlier rules whose batches still work out exactly as promised. Engines 0.15 and 0.16 only added
 * effects that no hero or monster of an older plan uses, and a plan carries its own templates
 * (logs compared over thousands of battles before each change). Rules 3 differ in one point, see `lossXp`.
 */
const COMPATIBLE_AUTO_RULES: ReadonlySet<string> = new Set(["0.14.0/3", "0.15.0/3", "0.16.0/3"]);
export const autoRulesFit = (rules: string): boolean => rules === AUTO_RULES || COMPATIBLE_AUTO_RULES.has(rules);

export function advanceAuto(plan: AutoPlan, state: AutoState, nowTick: number): AutoState {
  if (state.stop === null && !autoRulesFit(plan.rules)) return { ...state, stop: "updated", endTick: state.elapsedTicks };
  let next = state;
  while (next.stop === null) {
    const startTick = nextBattleTick(plan, next);
    if (startTick >= nowTick) break; // Still gathering, so there is nothing to work out yet.
    const result = currentAutoBattle(plan, next);
    if (startTick + result.ticks > nowTick) break;
    next = finishBattle(plan, next, result);
  }
  return next;
}

/** While the squad gathers, a stop ends the batch at once. A battle already under way still counts. */
export function requestAutoStop(plan: AutoPlan, state: AutoState, nowTick: number): AutoState {
  const settled = advanceAuto(plan, state, nowTick);
  if (settled.stop !== null || settled.stopAtTick !== null) return settled;
  if (nowTick <= nextBattleTick(plan, settled)) return { ...settled, stopAtTick: nowTick, stop: "manual", endTick: nowTick };
  return { ...settled, stopAtTick: nowTick };
}

export const autoTicks = (startedAtMs: number, nowMs: number): number => Math.max(0, Math.floor(((nowMs - startedAtMs) * TICKS_PER_SECOND) / 1000));

/** Battle lengths for this squad on unrelated seeds, shortest first. They say nothing about the real batch. */
export function sampleBattleTicks(plan: Pick<AutoPlan, "battle">, heroes: readonly AutoHero[], samples = 9): number[] {
  return Array.from({ length: samples }, (_, i) => fight(plan, heroes, seedFor(`sample:${i}`)).ticks).sort((a, b) => a - b);
}

/** Estimated seconds left, from finished battles or the usual length. It never uses the battle under way. */
export function estimateAutoSeconds(plan: AutoPlan, state: AutoState, nowTick: number): number {
  if (state.stop !== null) return 0;
  const done = state.battles.length;
  const usual = done > 0 ? state.elapsedTicks / done : plan.regroupTicks + plan.typicalTicks;
  const after = state.stopAtTick !== null ? 0 : plan.requested - done - 1;
  const current = Math.max(0, usual - (nowTick - state.elapsedTicks));
  return Math.ceil((current + after * usual) / TICKS_PER_SECOND);
}
