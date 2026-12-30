import { SHARDS_PER_CALL, SUMMON_RULES, heroesOf, summon, summonRates, EPIC_GUARANTEE, type GameData, type SummonSize, type SummonedHero } from "@valorspire/game-data";
import type { Clock } from "../clock.ts";
import type { Db } from "../db.ts";
import { AppError } from "../errors.ts";
import type { Player, Prisma, Summon } from "../generated/prisma/client.ts";
import { settleAuto } from "./auto.ts";
import type { SeedSource } from "./battles.ts";
import { lockPlayer } from "./squad.ts";

export interface SummonServiceDeps {
  db: Db;
  clock: Clock;
  data: GameData;
  seed: SeedSource;
}

/** What the summoning circle shows before a call. The rates are the ones in force, so the player always sees them first. */
export function summonView(player: Pick<Player, "gachaUnlocked" | "nameShards" | "summonPity" | "wishedHero" | "welcomeUsed">, data: GameData) {
  return {
    unlocked: player.gachaUnlocked,
    shards: player.nameShards,
    shardsPerCall: SHARDS_PER_CALL,
    ratesPerMille: summonRates(data.heroes),
    epicWithin: EPIC_GUARANTEE - player.summonPity,
    wishedHero: player.wishedHero,
    wishable: heroesOf(data.heroes, "epic"),
    freeTen: !player.welcomeUsed,
  };
}

export class SummonService {
  private readonly deps: SummonServiceDeps;

  constructor(deps: SummonServiceDeps) {
    this.deps = deps;
  }

  /** Pays, draws and grants in one step. Sending the same key again returns the stored result and charges nothing. */
  async call(accountId: string, count: SummonSize, idempotencyKey: string) {
    const { db, clock, data } = this.deps;
    return db.$transaction(async (tx) => {
      const player = await lockPlayer(tx, accountId);
      const now = clock.now();
      const existing = await tx.summon.findUnique({ where: { accountId_idempotencyKey: { accountId, idempotencyKey } } });
      if (existing) {
        if (existing.count !== count) throw new AppError("IDEMPOTENCY_CONFLICT", "This idempotency key was already used for a different request.");
        return { summon: this.view(existing), replayed: true };
      }
      if (!player.gachaUnlocked) throw new AppError("GACHA_LOCKED", "The summoning circle opens after the first clear of floor 5.");
      // A finished batch writes its experience first, so it cannot overwrite what this call grants.
      await settleAuto(tx, player, now);

      const welcome = count === 10 && !player.welcomeUsed;
      const cost = welcome ? 0 : count * SHARDS_PER_CALL;
      if (player.nameShards < cost) throw new AppError("SHARDS_NEEDED", "Not enough Name Shards.", { have: player.nameShards, need: cost });

      const owned = new Set<string>((await tx.hero.findMany({ where: { accountId }, select: { templateId: true } })).map((h) => h.templateId));
      const seed = this.deps.seed();
      const { results, pity, welcomeGift } = summon(data.heroes, { count, seed, pity: player.summonPity, wish: player.wishedHero, owned, welcome });
      for (const { heroId, fresh } of results) {
        if (fresh) await tx.hero.create({ data: { accountId, templateId: heroId, origin: "GACHA" } });
        else await tx.hero.update({ where: { accountId_templateId: { accountId, templateId: heroId } }, data: { souls: { increment: 1 } } });
      }
      // The gift is a hero the player does not have, granted in the same transaction as welcomeUsed, so it comes once.
      if (welcomeGift) await tx.hero.create({ data: { accountId, templateId: welcomeGift.heroId, origin: "GACHA" } });
      await tx.player.update({ where: { accountId }, data: { nameShards: { decrement: cost }, summonPity: pity, ...(welcome ? { welcomeUsed: true } : {}) } });
      const created = await tx.summon.create({
        data: {
          accountId,
          idempotencyKey,
          count,
          cost,
          seed: BigInt(seed),
          rules: SUMMON_RULES,
          dataVersion: data.dataVersion,
          wishedHero: player.wishedHero,
          pityBefore: player.summonPity,
          pityAfter: pity,
          results: results as unknown as Prisma.InputJsonValue,
          ...(welcomeGift ? { welcomeGift: welcomeGift as unknown as Prisma.InputJsonValue } : {}),
          createdAt: now,
        },
      });
      return { summon: this.view(created), replayed: false };
    });
  }

  /** Chooses which Epic to hope for. It can be changed at any time and does not touch the counter. */
  async wish(accountId: string, heroId: string | null): Promise<void> {
    const { db, data } = this.deps;
    if (heroId !== null && !heroesOf(data.heroes, "epic").includes(heroId)) throw new AppError("BAD_REQUEST", "Only an Epic hero can be wished for.");
    await db.player.update({ where: { accountId }, data: { wishedHero: heroId } });
  }

  private view(s: Summon) {
    return { id: s.id, count: s.count, cost: s.cost, epicWithin: EPIC_GUARANTEE - s.pityAfter, results: s.results as unknown as SummonedHero[], welcomeGift: (s.welcomeGift ?? null) as SummonedHero | null, createdAt: s.createdAt.toISOString() };
  }
}
