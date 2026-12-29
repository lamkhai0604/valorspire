import { randomInt } from "node:crypto";
import { gainXp, towerXp, type FirstClearReward, type GameData, type TowerResult } from "@valorspire/game-data";
import { ENGINE_VERSION, TICKS_PER_SECOND, runBattle, type BattleHeader, type BattleInput, type BattleResult, type HelperSpec } from "@valorspire/sim";
import type { Clock } from "../clock.ts";
import type { Db } from "../db.ts";
import { AppError } from "../errors.ts";
import type { Battle, Prisma } from "../generated/prisma/client.ts";
import { GACHA_UNLOCK_FLOOR, infirmarySeconds } from "../rules.ts";
import { settleAuto } from "./auto.ts";
import { secondsUntil } from "./heroes.ts";
import { lockPlayer, readySquad, resolvedInput, squadInput, type Tx } from "./squad.ts";

export type SeedSource = () => number;
export const cryptoSeed: SeedSource = () => randomInt(0, 2 ** 32);

export interface BattleServiceDeps {
  db: Db;
  clock: Clock;
  data: GameData;
  seed: SeedSource;
}

interface StartSpec {
  kind: "TOWER" | "DUNGEON";
  mode: "LIVE" | "DISPATCH";
  requestKey: string;
  floor?: number;
  dungeonId?: string;
  difficulty?: string;
  encounter: BattleInput["encounter"];
  helper?: HelperSpec;
  dispatchSeconds: number;
  /** Reward if this battle is won; tower first-clear is decided at settlement. */
  winReward: PinnedReward;
}

/** Fixed when the battle starts. `xp` is what a first clear gives each hero; repeats and losses give a share of it, less for heroes above `xpLevel`. */
type PinnedReward = { gold: number; ore: number; xp: number; xpLevel: number } & Partial<Pick<FirstClearReward, "shards" | "souls" | "joins">>;

type HeroGain = { heroId: string; xp: number; from: number; to: number };
type Reward = {
  gold: number;
  ore: number;
  /** Name Shards, on a first clear only. */
  shards: number;
  firstClear: boolean;
  gachaUnlocked: boolean;
  /** Hero Souls and story heroes, on a first clear only. */
  souls: Array<{ heroId: string; count: number }>;
  joined: Array<{ heroId: string; templateId: string; level: number }>;
  /** Experience each squad hero kept, fallen ones included, and its level before and after. Empty for dungeons. */
  heroes: HeroGain[];
};

const NO_REWARD: Reward = { gold: 0, ore: 0, shards: 0, firstClear: false, gachaUnlocked: false, souls: [], joined: [], heroes: [] };

/** Re-runs a stored battle from its persisted input alone. */
export function replayStoredBattle(stored: { input: unknown }): BattleResult {
  return runBattle(stored.input as BattleInput);
}

export class BattleService {
  private readonly deps: BattleServiceDeps;

  constructor(deps: BattleServiceDeps) {
    this.deps = deps;
  }

  async startTower(accountId: string, floor: number, idempotencyKey: string) {
    const def = this.deps.data.floors.find((f) => f.floor === floor);
    if (!def) throw new AppError("NOT_FOUND", `Floor ${floor} does not exist in this build.`);
    return this.start(accountId, idempotencyKey, {
      kind: "TOWER",
      mode: "LIVE",
      requestKey: `tower:${floor}`,
      floor,
      encounter: def.encounter,
      ...(def.helper ? { helper: def.helper } : {}),
      dispatchSeconds: 0,
      winReward: { ...def.firstClearReward, ore: 0, xp: def.xp, xpLevel: def.xpReferenceLevel },
    });
  }

  async startDungeon(accountId: string, dungeonId: string, difficulty: string, mode: "LIVE" | "DISPATCH", idempotencyKey: string) {
    const dungeon = this.deps.data.dungeons.find((d) => d.id === dungeonId);
    const diff = dungeon?.difficulties.find((x) => x.id === difficulty);
    if (!dungeon || !diff) throw new AppError("NOT_FOUND", "Unknown dungeon or difficulty.");
    return this.start(accountId, idempotencyKey, {
      kind: "DUNGEON",
      mode,
      requestKey: `dungeon:${dungeonId}:${difficulty}:${mode}`,
      dungeonId,
      difficulty,
      encounter: diff.encounter,
      dispatchSeconds: mode === "DISPATCH" ? diff.dispatchSeconds : 0,
      winReward: { gold: diff.reward.gold, ore: diff.reward.ore, xp: 0, xpLevel: 1 },
    });
  }

  private async start(accountId: string, idempotencyKey: string, spec: StartSpec) {
    const { db, clock, data } = this.deps;
    return db.$transaction(async (tx) => {
      const player = await lockPlayer(tx, accountId);
      const now = clock.now();
      await settleAuto(tx, player, now);

      const existing = await tx.battle.findUnique({ where: { accountId_idempotencyKey: { accountId, idempotencyKey } } });
      if (existing) {
        if (existing.requestKey !== spec.requestKey) {
          throw new AppError("IDEMPOTENCY_CONFLICT", "This idempotency key was already used for a different request.");
        }
        return { battle: this.view(existing, now), replayed: true };
      }

      if (spec.kind === "TOWER" && spec.floor! > player.highestFloor + 1) {
        throw new AppError("FLOOR_LOCKED", `Clear floor ${player.highestFloor + 1} first.`, { nextFloor: player.highestFloor + 1 });
      }

      // Repeats take time and share one clock with Auto Repeat, so they start there.
      if (spec.kind === "TOWER" && spec.floor! <= player.highestFloor) {
        throw new AppError("FLOOR_CLEARED", "This floor is cleared. Repeat it with Auto Repeat, one battle or more.", { floor: spec.floor });
      }

      const heroes = await readySquad(tx, accountId, now);
      // A guest the squad already has fights as the player's own copy and does not join a second time.
      const helper = spec.helper && !heroes.some((h) => h.templateId === spec.helper!.member.templateId) ? spec.helper : undefined;

      const seed = this.deps.seed();
      const { heroes: templates, squad, formation } = squadInput(data, player, heroes);
      const input: BattleInput = {
        seed,
        dataVersion: data.dataVersion,
        heroes: { ...data.heroes, ...templates },
        enemies: data.enemies,
        squad,
        formation,
        encounter: spec.encounter,
        ...(helper ? { helper } : {}),
      };
      const result = runBattle(input);
      const resolved = resolvedInput(input);
      const readyAt = new Date(now.getTime() + spec.dispatchSeconds * 1000);

      // A live battle keeps the squad for its real length, so skipping the replay gives no extra attempts.
      // Only a tower first clear frees it at once.
      const freeAtOnce = spec.kind === "TOWER" && result.outcome === "win";
      const backAt = spec.mode === "DISPATCH" || freeAtOnce ? readyAt : new Date(now.getTime() + (result.ticks * 1000) / TICKS_PER_SECOND);

      // Recovery starts when the squad is back.
      const fallen = new Set(result.fallenHeroIds);
      for (const h of heroes) {
        const patch: Prisma.HeroUpdateInput = {};
        if (!freeAtOnce) patch.busyUntil = backAt;
        if (fallen.has(h.id)) patch.injuredUntil = new Date(backAt.getTime() + infirmarySeconds(h.level, player.infirmaryLevel) * 1000);
        if (Object.keys(patch).length > 0) await tx.hero.update({ where: { id: h.id }, data: patch });
      }

      const created = await tx.battle.create({
        data: {
          accountId,
          idempotencyKey,
          requestKey: spec.requestKey,
          kind: spec.kind,
          mode: spec.mode,
          floor: spec.floor ?? null,
          dungeonId: spec.dungeonId ?? null,
          difficulty: spec.difficulty ?? null,
          seed: BigInt(seed),
          engineVersion: ENGINE_VERSION,
          dataVersion: data.dataVersion,
          input: resolved as unknown as Prisma.InputJsonValue,
          header: result.header as unknown as Prisma.InputJsonValue,
          pendingReward: spec.winReward,
          outcome: result.outcome,
          reason: result.reason,
          ticks: result.ticks,
          wavesCleared: result.wavesCleared,
          hash: result.hash,
          log: result.log as unknown as Prisma.InputJsonValue,
          injuredHeroIds: [...fallen],
          startedAt: now,
          readyAt,
        },
      });

      const battle = spec.mode === "LIVE" ? await this.settle(tx, created, now) : created;
      return { battle: this.view(battle, now), replayed: false };
    });
  }

  /** Grants the reward once and marks the battle claimed. Caller holds the player lock. */
  private async settle(tx: Tx, battle: Battle, now: Date) {
    const winReward = battle.pendingReward as PinnedReward;
    let reward: Reward = NO_REWARD;
    if (battle.outcome === "win") {
      if (battle.kind === "TOWER") {
        const floor = battle.floor!;
        const already = await tx.floorClear.findUnique({ where: { accountId_floor: { accountId: battle.accountId, floor } } });
        if (!already) {
          await tx.floorClear.create({ data: { accountId: battle.accountId, floor, battleId: battle.id, clearedAt: now } });
          const unlock = floor === GACHA_UNLOCK_FLOOR;
          const player = await tx.player.findUniqueOrThrow({ where: { accountId: battle.accountId } });
          await tx.player.update({
            where: { accountId: battle.accountId },
            data: {
              gold: { increment: winReward.gold },
              nameShards: { increment: winReward.shards ?? 0 },
              highestFloor: Math.max(player.highestFloor, floor),
              ...(unlock ? { gachaUnlocked: true } : {}),
            },
          });
          reward = { ...NO_REWARD, ...(await this.grantFirstClear(tx, battle.accountId, winReward)), gold: winReward.gold, shards: winReward.shards ?? 0, firstClear: true, gachaUnlocked: unlock && !player.gachaUnlocked };
        }
      } else {
        await tx.player.update({
          where: { accountId: battle.accountId },
          data: { gold: { increment: winReward.gold }, ore: { increment: winReward.ore } },
        });
        reward = { ...NO_REWARD, gold: winReward.gold, ore: winReward.ore };
      }
    }
    if (battle.kind === "TOWER") {
      const result = reward.firstClear ? "firstClear" : battle.outcome === "win" ? "repeatClear" : "loss";
      reward = { ...reward, heroes: await this.grantXp(tx, battle, winReward, result) };
    }
    return tx.battle.update({ where: { id: battle.id }, data: { reward, claimedAt: now } });
  }

  /** Souls and story heroes. The floor's one FloorClear row guarantees this runs once per account and floor. */
  private async grantFirstClear(tx: Tx, accountId: string, { souls = {}, joins }: PinnedReward): Promise<Pick<Reward, "souls" | "joined">> {
    const given: Reward["souls"] = [];
    for (const [templateId, count] of Object.entries(souls)) {
      const hero = await tx.hero.update({ where: { accountId_templateId: { accountId, templateId } }, data: { souls: { increment: count } } });
      given.push({ heroId: hero.id, count });
    }
    if (!joins) return { souls: given, joined: [] };
    // A player who already has this hero keeps that copy as it is (level, stars, souls).
    const owned = await tx.hero.findUnique({ where: { accountId_templateId: { accountId, templateId: joins.templateId } } });
    if (owned) return { souls: given, joined: [] };
    const hero = await tx.hero.create({ data: { accountId, templateId: joins.templateId, level: joins.level, origin: "HELPER" } });
    return { souls: given, joined: [{ heroId: hero.id, templateId: hero.templateId, level: hero.level }] };
  }

  /** Every hero of the squad that fought gains, fallen ones included. In the stored input, template ids are hero ids. */
  private async grantXp(tx: Tx, battle: Battle, pinned: PinnedReward, result: TowerResult): Promise<HeroGain[]> {
    const { squad } = battle.input as unknown as BattleInput;
    const heroes = await tx.hero.findMany({ where: { accountId: battle.accountId, id: { in: squad.map((m) => m.templateId) } }, orderBy: { squadSlot: "asc" } });
    const gains: HeroGain[] = [];
    for (const h of heroes) {
      const { level, xp, credited } = gainXp(h, towerXp(pinned.xp, result, h.level, pinned.xpLevel), h.stars);
      await tx.hero.update({ where: { id: h.id }, data: { level, xp } });
      gains.push({ heroId: h.id, xp: credited, from: h.level, to: level });
    }
    return gains;
  }

  async claim(accountId: string, battleId: string) {
    const { db, clock } = this.deps;
    return db.$transaction(async (tx) => {
      await lockPlayer(tx, accountId);
      const now = clock.now();
      const battle = await tx.battle.findFirst({ where: { id: battleId, accountId } });
      if (!battle) throw new AppError("NOT_FOUND", "Battle not found.");
      if (battle.claimedAt) return { battle: this.view(battle, now), alreadyClaimed: true };
      if (now < battle.readyAt) {
        throw new AppError("NOT_READY", "The squad has not come back yet.", { readyAt: battle.readyAt.toISOString(), secondsRemaining: secondsUntil(battle.readyAt, now) });
      }
      // The reward was pinned at start, so later changes to game data cannot change or break this payout.
      const settled = await this.settle(tx, battle, now);
      return { battle: this.view(settled, now), alreadyClaimed: false };
    });
  }

  async get(accountId: string, battleId: string) {
    const battle = await this.deps.db.battle.findFirst({ where: { id: battleId, accountId } });
    if (!battle) throw new AppError("NOT_FOUND", "Battle not found.");
    return this.view(battle, this.deps.clock.now());
  }

  /** A dispatch shows no result or log until readyAt, so the client cannot learn the outcome early. */
  private view(b: Battle, now: Date) {
    const revealed = now >= b.readyAt;
    const status = b.claimedAt ? "claimed" : revealed ? "ready" : "in_progress";
    return {
      id: b.id,
      kind: b.kind,
      mode: b.mode,
      floor: b.floor,
      dungeonId: b.dungeonId,
      difficulty: b.difficulty,
      status,
      startedAt: b.startedAt.toISOString(),
      readyAt: b.readyAt.toISOString(),
      claimedAt: b.claimedAt?.toISOString() ?? null,
      secondsRemaining: secondsUntil(b.readyAt, now),
      result: revealed
        ? {
            outcome: b.outcome,
            reason: b.reason,
            ticks: b.ticks,
            wavesCleared: b.wavesCleared,
            injuredHeroIds: b.injuredHeroIds,
            header: b.header as unknown as BattleHeader,
            hash: b.hash,
            log: b.log,
          }
        : null,
      reward: b.reward,
    };
  }
}
