import {
  AUTO_RULES,
  autoRulesFit,
  REGROUP_TICKS,
  advanceAuto,
  autoTicks,
  currentAutoBattle,
  estimateAutoSeconds,
  gainXp,
  newAutoState,
  nextBattleTick,
  replayAutoBattle,
  requestAutoStop,
  reserveFull,
  sampleBattleTicks,
  towerXp,
  xpEfficiencyPct,
  type AutoHero,
  type AutoPlan,
  type AutoState,
  type GameData,
} from "@valorspire/game-data";
import { TICKS_PER_SECOND, type BattleInput } from "@valorspire/sim";
import type { Clock } from "../clock.ts";
import type { Db } from "../db.ts";
import { AppError } from "../errors.ts";
import type { AutoBatch, Hero, Player, Prisma } from "../generated/prisma/client.ts";
import { infirmarySeconds } from "../rules.ts";
import type { SeedSource } from "./battles.ts";
import { lockPlayer, readySquad, resolvedInput, squadInput, type Tx } from "./squad.ts";

export interface AutoServiceDeps {
  db: Db;
  clock: Clock;
  data: GameData;
  seed: SeedSource;
}

/** What a batch row keeps: the plan and the squad as it was at the start. */
interface StoredPlan {
  plan: AutoPlan;
  squad: AutoHero[];
}

const json = (value: unknown) => value as Prisma.InputJsonValue;
const planOf = (b: AutoBatch) => b.plan as unknown as StoredPlan;
const stateOf = (b: AutoBatch) => b.state as unknown as AutoState;
const tickAt = (b: AutoBatch, now: Date) => autoTicks(b.startedAt.getTime(), now.getTime());
const timeOf = (b: AutoBatch, tick: number) => new Date(b.startedAt.getTime() + (tick * 1000) / TICKS_PER_SECOND);

const activeBatch = (tx: Tx, accountId: string) => tx.autoBatch.findFirst({ where: { accountId, endedAt: null } });

/** Stores a newer state: levels at once, and at the end the free heroes and injuries. Caller holds the player lock. */
async function save(tx: Tx, player: Player, batch: AutoBatch, state: AutoState): Promise<AutoBatch> {
  const before = stateOf(batch);
  if (state === before) return batch;
  const ended = state.stop !== null;
  const endedAt = ended ? timeOf(batch, state.endTick!) : null;
  const last = state.battles.at(-1);
  if (state.battles.length > before.battles.length) {
    for (const h of state.heroes) await tx.hero.update({ where: { id: h.id }, data: { level: h.level, xp: h.xp } });
  }
  if (endedAt) {
    await tx.hero.updateMany({ where: { autoBatchId: batch.id }, data: { autoBatchId: null } });
    // Recovery counts from the end of the battle, however late the player comes back.
    for (const id of last?.fallen ?? []) {
      const level = last!.heroes.find((h) => h.id === id)!.from;
      await tx.hero.update({ where: { id }, data: { injuredUntil: new Date(endedAt.getTime() + infirmarySeconds(level, player.infirmaryLevel) * 1000) } });
    }
  }
  return tx.autoBatch.update({ where: { id: batch.id }, data: { state: json(state), endedAt } });
}

/** Pays every battle that is due. Every account operation runs this first, so nothing sees stale heroes. */
export async function settleAuto(tx: Tx, player: Player, now: Date): Promise<AutoBatch | null> {
  const batch = await activeBatch(tx, player.accountId);
  if (!batch) return null;
  return save(tx, player, batch, advanceAuto(planOf(batch).plan, stateOf(batch), tickAt(batch, now)));
}

/** Earned results only. The battle under way appears as a number and a start time, never as a result. */
export function autoView(batch: AutoBatch, now: Date) {
  const { plan, squad } = planOf(batch);
  const state = stateOf(batch);
  const tick = tickAt(batch, now);
  const running = state.stop === null;
  const secondsRemaining = estimateAutoSeconds(plan, state, tick);
  return {
    id: batch.id,
    floor: plan.floor,
    requested: plan.requested,
    completed: state.battles.length,
    wins: state.battles.filter((b) => b.outcome === "win").length,
    status: !running ? "ended" : state.stopAtTick !== null ? "stopping" : "running",
    stopReason: state.stop,
    startedAt: batch.startedAt.toISOString(),
    endedAt: batch.endedAt?.toISOString() ?? null,
    elapsedSeconds: running ? Math.floor(tick / TICKS_PER_SECOND) : state.endTick! / TICKS_PER_SECOND,
    /** The battle under way, or the next one while the squad gathers: then `startedAt` is still ahead. */
    current: running ? { index: state.battles.length, startedAt: timeOf(batch, nextBattleTick(plan, state)).toISOString() } : null,
    /** An estimate from finished battles, not a promise. */
    estimate: running ? { secondsRemaining, finishAt: new Date(now.getTime() + secondsRemaining * 1000).toISOString() } : null,
    heroes: squad.map((h) => {
      const current = state.heroes.find((x) => x.id === h.id)!;
      const xp = state.battles.reduce((sum, b) => sum + b.heroes.find((x) => x.id === h.id)!.xp, 0);
      return { heroId: h.id, xp, from: h.level, to: current.level };
    }),
    battles: state.battles.map((b, index) => ({ index, outcome: b.outcome, ticks: b.ticks, fallenHeroIds: b.fallen })),
  };
}

export class AutoService {
  private readonly deps: AutoServiceDeps;

  constructor(deps: AutoServiceDeps) {
    this.deps = deps;
  }

  private planFor(player: Player, floorNumber: number, requested: number, heroes: Hero[], seed: number): StoredPlan {
    const { data } = this.deps;
    const floor = data.floors.find((f) => f.floor === floorNumber);
    if (!floor) throw new AppError("NOT_FOUND", `Floor ${floorNumber} does not exist in this build.`);
    const { heroes: templates, ...lineup } = squadInput(data, player, heroes);
    const input: BattleInput = {
      seed: 0,
      dataVersion: data.dataVersion,
      heroes: { ...data.heroes, ...templates },
      enemies: data.enemies,
      ...lineup,
      // The story guest came for the first clear only.
      encounter: floor.encounter,
    };
    const { seed: _seed, squad: _squad, ...battle } = resolvedInput(input);
    const squad = heroes.map((h): AutoHero => ({ id: h.id, slot: h.squadSlot!, level: h.level, xp: h.xp, stars: h.stars }));
    const samples = sampleBattleTicks({ battle }, squad);
    return { squad, plan: { rules: AUTO_RULES, floor: floorNumber, requested, seed, battle, floorXp: floor.xp, referenceLevel: floor.xpReferenceLevel, regroupTicks: REGROUP_TICKS, typicalTicks: samples[samples.length >> 1]! } };
  }

  private requireCleared(player: Player, floor: number) {
    if (floor > player.highestFloor) throw new AppError("FLOOR_LOCKED", "Auto Repeat needs a floor you have already cleared.", { highestFloor: player.highestFloor });
  }

  /** What the player sees before starting: a time range and how much experience each hero still earns here. */
  async preview(accountId: string, floor: number) {
    const { db, clock } = this.deps;
    return db.$transaction(async (tx) => {
      const player = await lockPlayer(tx, accountId);
      const now = clock.now();
      await settleAuto(tx, player, now);
      this.requireCleared(player, floor);
      const { plan, squad } = this.planFor(player, floor, 1, await readySquad(tx, accountId, now), 0);
      const samples = sampleBattleTicks(plan, squad);
      return {
        floor,
        /** Pause before every battle, on top of the battle itself. */
        regroupSeconds: plan.regroupTicks / TICKS_PER_SECOND,
        secondsPerBattle: { min: samples[0]! / TICKS_PER_SECOND, max: samples.at(-1)! / TICKS_PER_SECOND },
        heroes: squad.map((h) => ({ heroId: h.id, xpEfficiencyPct: xpEfficiencyPct(h.level, plan.referenceLevel), xpPerWin: gainXp(h, towerXp(plan.floorXp, "repeatClear", h.level, plan.referenceLevel), h.stars).credited, reserveFull: reserveFull(h, h.stars) })),
      };
    });
  }

  async start(accountId: string, floor: number, requested: number, idempotencyKey: string) {
    const { db, clock } = this.deps;
    return db.$transaction(async (tx) => {
      const player = await lockPlayer(tx, accountId);
      const now = clock.now();
      const active = await settleAuto(tx, player, now);
      const existing = await tx.autoBatch.findUnique({ where: { accountId_idempotencyKey: { accountId, idempotencyKey } } });
      if (existing) {
        const { plan } = planOf(existing);
        if (plan.floor !== floor || plan.requested !== requested) {
          throw new AppError("IDEMPOTENCY_CONFLICT", "This idempotency key was already used for a different request.");
        }
        return { auto: autoView(existing, now), replayed: true };
      }
      if (active && !active.endedAt) throw new AppError("AUTO_ACTIVE", "An Auto Repeat is already running.", { autoId: active.id });
      this.requireCleared(player, floor);
      const heroes = await readySquad(tx, accountId, now);
      if (heroes.every((h) => reserveFull(h, h.stars))) throw new AppError("RESERVES_FULL", "Every hero has reached its experience limit.");
      const stored = this.planFor(player, floor, requested, heroes, this.deps.seed());
      const batch = await tx.autoBatch.create({
        data: { accountId, idempotencyKey, plan: json(stored), state: json(newAutoState(stored.squad)), startedAt: now },
      });
      await tx.hero.updateMany({ where: { id: { in: heroes.map((h) => h.id) } }, data: { autoBatchId: batch.id } });
      return { auto: autoView(batch, now), replayed: false };
    });
  }

  /**
   * The battle under way still counts, so stopping cannot be used to escape a bad fight.
   * It names its batch, so a late retry can never stop a newer one. Repeating it is harmless.
   */
  async stop(accountId: string, id: string) {
    const { db, clock } = this.deps;
    return db.$transaction(async (tx) => {
      const player = await lockPlayer(tx, accountId);
      const now = clock.now();
      const batch = await tx.autoBatch.findFirst({ where: { id, accountId } });
      if (!batch) throw new AppError("NOT_FOUND", "Auto Repeat not found.");
      if (batch.endedAt) return { auto: autoView(batch, now) };
      const state = requestAutoStop(planOf(batch).plan, stateOf(batch), tickAt(batch, now));
      return { auto: autoView(await save(tx, player, batch, state), now) };
    });
  }

  /** Hides a finished batch from `/me` once the player has seen its summary. */
  async acknowledge(accountId: string, id: string) {
    const { count } = await this.deps.db.autoBatch.updateMany({ where: { id, accountId, endedAt: { not: null } }, data: { seenAt: this.deps.clock.now() } });
    if (count === 0) throw new AppError("NOT_FOUND", "No finished Auto Repeat with this id.");
  }

  /** A finished battle in full, or the one under way up to this moment and without its result. */
  async watch(accountId: string, id: string, index: number) {
    const { db, clock } = this.deps;
    return db.$transaction(async (tx) => {
      const player = await lockPlayer(tx, accountId);
      const now = clock.now();
      await settleAuto(tx, player, now);
      const batch = await tx.autoBatch.findFirst({ where: { id, accountId } });
      if (!batch) throw new AppError("NOT_FOUND", "Auto Repeat not found.");
      const { plan, squad } = planOf(batch);
      const state = stateOf(batch);
      const units = (allies: ReturnType<typeof currentAutoBattle>["allies"]) => allies.map(({ uid, templateId, maxHp }) => ({ uid, heroId: templateId, maxHp }));
      if (!autoRulesFit(plan.rules)) throw new AppError("NOT_FOUND", "This battle was fought under older rules and can no longer be shown.");
      if (index < state.battles.length) {
        const r = replayAutoBattle(plan, squad, index, state.battles);
        return { index, live: false, units: units(r.allies), outcome: r.outcome, ticks: r.ticks, log: r.log };
      }
      if (index > state.battles.length || state.stop !== null) throw new AppError("NOT_READY", "This battle has not started.");
      const tick = tickAt(batch, now) - nextBattleTick(plan, state);
      const r = currentAutoBattle(plan, state);
      return { index, live: true, units: units(r.allies), outcome: null, ticks: Math.max(0, tick), log: r.log.filter((e) => e.t <= tick) };
    });
  }
}
