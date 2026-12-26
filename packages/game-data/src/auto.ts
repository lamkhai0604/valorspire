/**
 * Tower Auto Repeat (ai-workspace valorspire/Plan/AUTO-REPEAT-v0.1.md).
 *
 * Battles are worked out one at a time, only once they are due. The state after
 * battle N depends only on the plan and N, never on when or how often it is
 * asked for, so watching, being away and reconnecting all give the same result.
 */
import { ENGINE_VERSION, TICKS_PER_SECOND, cyrb53, runBattle, type BattleInput, type BattleResult, type Outcome } from "@valorspire/sim";
import { gainXp, reserveFull, towerXp, type HeroXp } from "./xp.ts";

/**
 * The code a running batch depends on. Raise the last part when experience or
 * stop rules change, so an old batch is never continued under new rules.
 */
export const AUTO_RULES = `${ENGINE_VERSION}/2`;

export const AUTO_BATCH_SIZES = [1, 5, 10, 20] as const;

export interface AutoHero extends HeroXp {
  /** Key of this hero's template in `battle.heroes`. */
  id: string;
  slot: number;
  stars: number;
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
  /** Usual length of one battle for this squad, for estimates only. */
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
  /** Combined length of the finished battles. */
  elapsedTicks: number;
  /** When the player asked to stop. The battle under way at that moment still counts. */
  stopAtTick: number | null;
  stop: AutoStop | null;
}

export const newAutoState = (heroes: readonly AutoHero[]): AutoState => ({
  heroes: heroes.map((h) => ({ ...h })),
  battles: [],
  elapsedTicks: 0,
  stopAtTick: null,
  stop: null,
});

const seedFor = (key: string): number => parseInt(cyrb53(key).slice(-8), 16);

/** The battle now under way. PRIVATE: its result must not reach the player before it is due. */
export function currentAutoBattle(plan: AutoPlan, state: AutoState): BattleResult {
  return fight(plan, state.heroes, seedFor(`auto:${plan.seed}:${state.battles.length}`));
}

function fight(plan: Pick<AutoPlan, "battle">, heroes: readonly AutoHero[], seed: number): BattleResult {
  return runBattle({ ...plan.battle, seed, squad: heroes.map((h) => ({ templateId: h.id, slot: h.slot, level: h.level, stars: h.stars })) });
}

/** Replays a finished battle from the levels the squad had at the time. */
export function replayAutoBattle(plan: AutoPlan, start: readonly AutoHero[], index: number, battles: readonly AutoBattle[]): BattleResult {
  const levels = new Map(battles[index]!.heroes.map((h) => [h.id, h.from]));
  return fight(plan, start.map((h) => ({ ...h, level: levels.get(h.id)! })), seedFor(`auto:${plan.seed}:${index}`));
}

function finishBattle(plan: AutoPlan, state: AutoState, result: BattleResult): AutoState {
  const share = result.outcome === "win" ? "repeatClear" : "loss";
  const gains = state.heroes.map((h) => ({ hero: h, next: gainXp(h, towerXp(plan.floorXp, share, h.level, plan.referenceLevel), h.stars) }));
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
  const elapsedTicks = state.elapsedTicks + result.ticks;
  let stop: AutoStop | null = null;
  if (result.outcome !== "win") stop = "defeat";
  else if (result.fallenHeroIds.length > 0) stop = "casualty";
  else if (battles.length >= plan.requested) stop = "completed";
  else if (heroes.every((h) => reserveFull(h, h.stars))) stop = "reservesFull";
  else if (state.stopAtTick !== null && elapsedTicks >= state.stopAtTick) stop = "manual";
  return { ...state, heroes, battles, elapsedTicks, stop };
}

/**
 * Settles every battle that has ended by `nowTick`, in order. A batch started
 * under other rules ends after its last paid battle, because its next one can
 * no longer be worked out as promised.
 */
export function advanceAuto(plan: AutoPlan, state: AutoState, nowTick: number): AutoState {
  if (state.stop === null && plan.rules !== AUTO_RULES) return { ...state, stop: "updated" };
  let next = state;
  while (next.stop === null) {
    // A battle takes at least one tick, so this skips needless work on frequent polls.
    if (next.elapsedTicks >= nowTick) break;
    const result = currentAutoBattle(plan, next);
    if (next.elapsedTicks + result.ticks > nowTick) break;
    next = finishBattle(plan, next, result);
  }
  return next;
}

/** A stop on the exact tick a battle ends starts no other. A battle already under way still counts. */
export function requestAutoStop(plan: AutoPlan, state: AutoState, nowTick: number): AutoState {
  const settled = advanceAuto(plan, state, nowTick);
  if (settled.stop !== null || settled.stopAtTick !== null) return settled;
  if (settled.elapsedTicks >= nowTick) return { ...settled, stopAtTick: nowTick, stop: "manual" };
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
  const usual = done > 0 ? state.elapsedTicks / done : plan.typicalTicks;
  const after = state.stopAtTick !== null ? 0 : plan.requested - done - 1;
  const current = Math.max(0, usual - (nowTick - state.elapsedTicks));
  return Math.ceil((current + after * usual) / TICKS_PER_SECOND);
}
