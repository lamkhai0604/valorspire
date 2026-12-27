import { ROLE_TO_CLASS, gainXp, levelCap, nextStar, trainingBudget, xpToNext, type GameData } from "@valorspire/game-data";
import type { FormationId } from "@valorspire/sim";
import type { Clock } from "../clock.ts";
import type { Db } from "../db.ts";
import { AppError } from "../errors.ts";
import { REQUIRED_SQUAD_SIZE } from "../rules.ts";
import { autoView, settleAuto } from "./auto.ts";
import { heroStatus, secondsUntil } from "./heroes.ts";
import { lockPlayer } from "./squad.ts";
import { summonView } from "./summon.ts";

export interface PlayerServiceDeps {
  db: Db;
  clock: Clock;
  data: GameData;
}

export class PlayerService {
  private readonly deps: PlayerServiceDeps;

  constructor(deps: PlayerServiceDeps) {
    this.deps = deps;
  }

  async state(accountId: string) {
    const { db, clock, data } = this.deps;
    const now = clock.now();
    const player = await db.$transaction(async (tx) => {
      const locked = await lockPlayer(tx, accountId);
      await settleAuto(tx, locked, now);
      return locked;
    });
    const [auto, heroes, pending] = await Promise.all([
      db.autoBatch.findFirst({ where: { accountId, seenAt: null }, orderBy: { startedAt: "desc" } }),
      db.hero.findMany({ where: { accountId }, orderBy: [{ squadSlot: "asc" }, { createdAt: "asc" }] }),
      db.battle.findMany({
        where: { accountId, mode: "DISPATCH", claimedAt: null },
        orderBy: { readyAt: "asc" },
        select: { id: true, dungeonId: true, difficulty: true, readyAt: true },
      }),
    ]);
    return {
      serverTime: now.toISOString(),
      dataVersion: data.dataVersion,
      resources: { gold: player.gold, ore: player.ore },
      tower: { highestFloor: player.highestFloor, nextFloor: Math.min(player.highestFloor + 1, data.floors.length), floors: data.floors.length },
      gachaUnlocked: player.gachaUnlocked,
      summon: summonView(player, data),
      infirmaryLevel: player.infirmaryLevel,
      formation: player.formation,
      heroes: heroes.map((h) => {
        const s = heroStatus(h, now);
        const def = data.heroes[h.templateId];
        const next = nextStar(h.stars);
        return {
          id: h.id,
          templateId: h.templateId,
          name: def?.name ?? h.templateId,
          origin: h.origin,
          level: h.level,
          xp: h.xp,
          /** Size of the bar. At the level cap it is the size of the reserve. */
          xpToNext: xpToNext(h.level),
          levelCap: levelCap(h.stars),
          stars: h.stars,
          souls: h.souls,
          rarity: def?.rarity ?? null,
          heroClass: def ? ROLE_TO_CLASS[def.role] : null,
          trainingBudget: trainingBudget(h.stars),
          nextStar: next && { stars: next.stars, souls: next.souls },
          squadSlot: h.squadSlot,
          status: s.status,
          secondsRemaining: secondsUntil(s.until, now),
        };
      }),
      /** The running Auto Repeat, or the last one until its summary is acknowledged. */
      auto: auto && autoView(auto, now),
      dispatches: pending.map((b) => ({
        battleId: b.id,
        dungeonId: b.dungeonId,
        difficulty: b.difficulty,
        readyAt: b.readyAt.toISOString(),
        secondsRemaining: secondsUntil(b.readyAt, now),
      })),
    };
  }

  /**
   * Raises a hero to `stars`, one star above its current ones, and spends the Souls.
   * Naming the target makes a retry harmless: a hero already there is left alone.
   */
  async ascend(accountId: string, heroId: string, stars: number) {
    const { db, clock } = this.deps;
    await db.$transaction(async (tx) => {
      await settleAuto(tx, await lockPlayer(tx, accountId), clock.now());
      const hero = await tx.hero.findFirst({ where: { id: heroId, accountId } });
      if (!hero) throw new AppError("NOT_FOUND", "Hero not found.");
      if (hero.stars >= stars) return;
      // A running batch fixed the hero's stars at its start.
      if (hero.autoBatchId) throw new AppError("AUTO_ACTIVE", "Stop the Auto Repeat before raising this hero.", { autoId: hero.autoBatchId });
      const next = nextStar(hero.stars);
      if (next?.stars !== stars) throw new AppError("BAD_REQUEST", "Raise a hero one star at a time.", { nextStar: next?.stars ?? null });
      if (hero.souls < next.souls) throw new AppError("SOULS_NEEDED", "Not enough Hero Souls.", { have: hero.souls, need: next.souls });
      // The higher cap lets the hero use any experience it had in reserve.
      const { level, xp } = gainXp(hero, 0, stars);
      await tx.hero.update({ where: { id: hero.id }, data: { stars, level, xp, souls: { decrement: next.souls } } });
    });
    return this.state(accountId);
  }

  /** Replaces the squad, and the formation if one is given. Availability is checked when a battle starts, not here. */
  async setSquad(accountId: string, slots: Array<{ slot: number; heroId: string }>, formation?: FormationId) {
    const { db, clock } = this.deps;
    if (slots.length < 1 || slots.length > REQUIRED_SQUAD_SIZE) throw new AppError("SQUAD_INVALID", `A squad has 1-${REQUIRED_SQUAD_SIZE} heroes.`);
    if (new Set(slots.map((s) => s.slot)).size !== slots.length) throw new AppError("SQUAD_INVALID", "Each slot can hold one hero.");
    if (new Set(slots.map((s) => s.heroId)).size !== slots.length) throw new AppError("SQUAD_INVALID", "A hero can only take one slot.");
    await db.$transaction(async (tx) => {
      const active = await settleAuto(tx, await lockPlayer(tx, accountId), clock.now());
      if (active && !active.endedAt) throw new AppError("AUTO_ACTIVE", "Stop the Auto Repeat before changing the squad.", { autoId: active.id });
      const owned = await tx.hero.count({ where: { accountId, id: { in: slots.map((s) => s.heroId) } } });
      if (owned !== slots.length) throw new AppError("SQUAD_INVALID", "Every hero in the squad must belong to this account.");
      await tx.hero.updateMany({ where: { accountId }, data: { squadSlot: null } });
      if (formation) await tx.player.update({ where: { accountId }, data: { formation } });
      for (const s of slots) await tx.hero.update({ where: { id: s.heroId }, data: { squadSlot: s.slot } });
    });
    return this.state(accountId);
  }
}
