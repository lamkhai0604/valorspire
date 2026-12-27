import type { GameData } from "@valorspire/game-data";
import type { BattleInput, FormationId, UnitTemplate } from "@valorspire/sim";
import { AppError } from "../errors.ts";
import type { Hero, Player, Prisma } from "../generated/prisma/client.ts";
import { REQUIRED_SQUAD_SIZE } from "../rules.ts";
import { heroStatus, secondsUntil } from "./heroes.ts";

export type Tx = Prisma.TransactionClient;

/** Serialises all battle writes for one account, so checks and rewards cannot race. */
export async function lockPlayer(tx: Tx, accountId: string) {
  await tx.$queryRaw`SELECT 1 FROM "Player" WHERE "accountId" = ${accountId}::uuid FOR UPDATE`;
  return tx.player.findUniqueOrThrow({ where: { accountId } });
}

/** The full squad in slot order, or an error that names who is not ready. */
export async function readySquad(tx: Tx, accountId: string, now: Date): Promise<Hero[]> {
  const heroes = await tx.hero.findMany({ where: { accountId, squadSlot: { not: null } }, orderBy: { squadSlot: "asc" } });
  if (heroes.length !== REQUIRED_SQUAD_SIZE) {
    throw new AppError("SQUAD_INVALID", `A battle needs ${REQUIRED_SQUAD_SIZE} heroes in the squad.`, { squadSize: heroes.length });
  }
  const unavailable = heroes
    .map((h) => ({ id: h.id, ...heroStatus(h, now) }))
    .filter((h) => h.status !== "ready")
    .map((h) => ({ heroId: h.id, status: h.status, secondsRemaining: secondsUntil(h.until, now) }));
  if (unavailable.length > 0) throw new AppError("HERO_UNAVAILABLE", "Some squad heroes are not ready.", { heroes: unavailable });
  return heroes;
}

/**
 * Engine templates are built per owned hero (template id = hero id), so fallen
 * heroes come back as account hero ids and training can later change one hero's stats.
 */
export function squadInput(data: GameData, player: Pick<Player, "formation">, heroes: Hero[]): Required<Pick<BattleInput, "heroes" | "squad" | "formation">> {
  const templates: Record<string, UnitTemplate> = {};
  const squad = heroes.map((h) => {
    const base = data.heroes[h.templateId];
    if (!base) throw new Error(`hero ${h.id} has unknown template ${h.templateId}`);
    templates[h.id] = { ...base, id: h.id };
    return { templateId: h.id, slot: h.squadSlot!, level: h.level, stars: h.stars };
  });
  return { heroes: templates, squad, formation: player.formation as FormationId };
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
    ...(input.formation ? { formation: input.formation } : {}),
    ...(input.helper ? { helper: input.helper } : {}),
    encounter: input.encounter,
    ...(input.requireSquadSurvivor !== undefined ? { requireSquadSurvivor: input.requireSquadSurvivor } : {}),
  };
}
