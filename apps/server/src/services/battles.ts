import { randomInt } from "node:crypto";
import { floorXp, gainXp, towerXp, type GameData } from "@valorspire/game-data";
import { ENGINE_VERSION, runBattle, type BattleHeader, type BattleInput, type BattleResult, type HelperSpec, type UnitTemplate } from "@valorspire/sim";
import type { Clock } from "../clock.ts";
import type { Db } from "../db.ts";
import { AppError } from "../errors.ts";
import type { Battle, Hero, Prisma } from "../generated/prisma/client.ts";
import { GACHA_UNLOCK_FLOOR, REQUIRED_SQUAD_SIZE, infirmarySeconds } from "../rules.ts";
import { heroStatus, secondsUntil } from "./heroes.ts";

type Tx = Prisma.TransactionClient;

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

/** Fixed when the battle starts. `xp` is what a first clear gives each hero; repeats and losses give a share of it. */
type PinnedReward = { gold: number; ore: number; xp: number };

type LevelUp = { heroId: string; from: number; to: number };
type Reward = {
  gold: number;
  ore: number;
  firstClear: boolean;
  gachaUnlocked: boolean;
  /** Experience granted to every squad hero, fallen ones included. */
  xp: number;
  levelUps: LevelUp[];
};

const NO_REWARD: Reward = { gold: 0, ore: 0, firstClear: false, gachaUnlocked: false, xp: 0, levelUps: [] };

/**
 * Engine templates are built per owned hero (template id = hero id), so fallen
 * heroes come back as account hero ids and training can later change one hero's stats.
 */
function squadInput(data: GameData, heroes: Hero[]): Pick<BattleInput, "heroes" | "squad"> {
  const templates: Record<string, UnitTemplate> = {};
  const squad = heroes.map((h) => {
    const base = data.heroes[h.templateId];
    if (!base) throw new Error(`hero ${h.id} has unknown template ${h.templateId}`);
    templates[h.id] = { ...base, id: h.id };
    return { templateId: h.id, slot: h.squadSlot!, level: h.level, stars: h.stars };
  });
  return { heroes: templates, squad };
}

/** Keeps only the templates the battle used, so the stored input is complete and self-contained. */
export function resolvedInput(input: BattleInput): BattleInput {
  const heroIds = new Set<string>(input.squad.map((m) => m.templateId));
  if (input.helper) heroIds.add(input.helper.member.templateId);
  const enemyIds = new Set(input.encounter.waves.flatMap((w) => w.enemies.map((e) => e.templateId)));
  const pick = (all: Readonly<Record<string, UnitTemplate>>, ids: Set<string>) =>
    Object.fromEntries([...ids].sort().map((id) => [id, all[id]!]));
  return {
    seed: input.seed,
    dataVersion: input.dataVersion,
    heroes: pick(input.heroes, heroIds),
    enemies: pick(input.enemies, enemyIds),
    squad: input.squad,
    ...(input.helper ? { helper: input.helper } : {}),
    encounter: input.encounter,
    ...(input.requireSquadSurvivor !== undefined ? { requireSquadSurvivor: input.requireSquadSurvivor } : {}),
  };
}

/** Re-runs a stored battle from its persisted input alone. */
export function replayStoredBattle(stored: { input: unknown }): BattleResult {
  return runBattle(stored.input as BattleInput);
}

export class BattleService {
  private readonly deps: BattleServiceDeps;

  constructor(deps: BattleServiceDeps) {
    this.deps = deps;
  }

  /** Serialises all battle writes for one account, so checks and rewards cannot race. */
  private async lockPlayer(tx: Tx, accountId: string) {
    await tx.$queryRaw`SELECT 1 FROM "Player" WHERE "accountId" = ${accountId}::uuid FOR UPDATE`;
    return tx.player.findUniqueOrThrow({ where: { accountId } });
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
      winReward: { gold: def.firstClearReward.gold, ore: 0, xp: floorXp(floor) },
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
      winReward: { gold: diff.reward.gold, ore: diff.reward.ore, xp: 0 },
    });
  }

  private async start(accountId: string, idempotencyKey: string, spec: StartSpec) {
    const { db, clock, data } = this.deps;
    return db.$transaction(async (tx) => {
      const player = await this.lockPlayer(tx, accountId);
      const now = clock.now();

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

      const heroes = await tx.hero.findMany({ where: { accountId, squadSlot: { not: null } }, orderBy: { squadSlot: "asc" } });
      if (heroes.length !== REQUIRED_SQUAD_SIZE) {
        throw new AppError("SQUAD_INVALID", `A battle needs ${REQUIRED_SQUAD_SIZE} heroes in the squad.`, { squadSize: heroes.length });
      }
      const unavailable = heroes
        .map((h) => ({ id: h.id, ...heroStatus(h, now) }))
        .filter((h) => h.status !== "ready")
        .map((h) => ({ heroId: h.id, status: h.status, secondsRemaining: secondsUntil(h.until, now) }));
      if (unavailable.length > 0) throw new AppError("HERO_UNAVAILABLE", "Some squad heroes are not ready.", { heroes: unavailable });

      const seed = this.deps.seed();
      const { heroes: templates, squad } = squadInput(data, heroes);
      const input: BattleInput = {
        seed,
        dataVersion: data.dataVersion,
        heroes: { ...data.heroes, ...templates },
        enemies: data.enemies,
        squad,
        encounter: spec.encounter,
        ...(spec.helper ? { helper: spec.helper } : {}),
      };
      const result = runBattle(input);
      const resolved = resolvedInput(input);
      const readyAt = new Date(now.getTime() + spec.dispatchSeconds * 1000);

      // Injuries start when the result becomes real for the player.
      const fallen = new Set(result.fallenHeroIds);
      for (const h of heroes) {
        const patch: Prisma.HeroUpdateInput = {};
        if (spec.mode === "DISPATCH") patch.busyUntil = readyAt;
        if (fallen.has(h.id)) patch.injuredUntil = new Date(readyAt.getTime() + infirmarySeconds(h.level, player.infirmaryLevel) * 1000);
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
              highestFloor: Math.max(player.highestFloor, floor),
              ...(unlock ? { gachaUnlocked: true } : {}),
            },
          });
          reward = { ...NO_REWARD, gold: winReward.gold, firstClear: true, gachaUnlocked: unlock && !player.gachaUnlocked };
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
      const xp = towerXp(winReward.xp, reward.firstClear ? "firstClear" : battle.outcome === "win" ? "repeatClear" : "loss");
      reward = { ...reward, xp, levelUps: await this.grantXp(tx, battle, xp) };
    }
    return tx.battle.update({ where: { id: battle.id }, data: { reward, claimedAt: now } });
  }

  /** Every hero of the squad that fought gets the same experience. In the stored input, template ids are hero ids. */
  private async grantXp(tx: Tx, battle: Battle, xp: number): Promise<LevelUp[]> {
    const { squad } = battle.input as unknown as BattleInput;
    const heroes = await tx.hero.findMany({ where: { accountId: battle.accountId, id: { in: squad.map((m) => m.templateId) } }, orderBy: { squadSlot: "asc" } });
    const levelUps: LevelUp[] = [];
    for (const h of heroes) {
      const next = gainXp(h, xp, h.stars);
      await tx.hero.update({ where: { id: h.id }, data: next });
      if (next.level > h.level) levelUps.push({ heroId: h.id, from: h.level, to: next.level });
    }
    return levelUps;
  }

  async claim(accountId: string, battleId: string) {
    const { db, clock } = this.deps;
    return db.$transaction(async (tx) => {
      await this.lockPlayer(tx, accountId);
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
