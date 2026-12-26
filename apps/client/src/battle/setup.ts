import { placeholderData, type FloorDef } from "@valorspire/game-data";
import { runBattle, scaleStats, type BattleResult, type UnitTemplate } from "@valorspire/sim";
import type { HeroId } from "../world/heroes.ts";

export type MonsterId = "slime";

export interface UnitInfo {
  uid: string;
  side: "ally" | "enemy";
  slot: number;
  maxHp: number;
  /** Fights at close range, so it runs up to the front line. */
  melee: boolean;
  look: { type: "hero"; hero: HeroId } | { type: "monster"; monster: MonsterId };
}

export interface Battle {
  floor: number;
  result: BattleResult;
  units: UnitInfo[];
}

/**
 * PROVISIONAL casting: which hero stands in for each placeholder template of
 * the starter squad (tank, warrior, archer, healer). The team has not assigned
 * roles to the four heroes yet.
 */
const HERO_FOR_TEMPLATE: Record<string, HeroId> = { H01: "kaelen", H02: "corin", H04: "elyra", H06: "mira" };
/** Floor 1 is two Starshard Slimes. Other floors need their own monsters before they can be shown. */
const MONSTER_FOR_TEMPLATE: Record<string, MonsterId> = { E01: "slime" };

export const PLAYABLE_FLOORS: readonly number[] = [1];

const isMelee = (template: UnitTemplate) => template.stats.range === 1;

/**
 * PROTOTYPE ONLY: runs the battle in the browser with placeholder data. In the
 * real game the server runs it and sends this result; everything after this
 * function only replays the log and never decides anything.
 */
export function fightFloor(floorNumber: number, seed: number): Battle {
  const data = placeholderData;
  const floor: FloorDef | undefined = data.floors.find((f) => f.floor === floorNumber);
  if (!floor || !PLAYABLE_FLOORS.includes(floorNumber)) throw new Error(`floor ${floorNumber} cannot be shown yet`);
  const result = runBattle({ seed, dataVersion: data.dataVersion, heroes: data.heroes, enemies: data.enemies, squad: data.starterSquad, encounter: floor.encounter });

  const allies = data.starterSquad.map((member): UnitInfo => {
    const uid = `A${member.slot}`;
    const hero = HERO_FOR_TEMPLATE[member.templateId];
    if (!hero) throw new Error(`no hero art for ${member.templateId}`);
    const template = data.heroes[member.templateId]!;
    return { uid, side: "ally", slot: member.slot, maxHp: scaleStats(template.stats, member.level, member.stars).hp, melee: isMelee(template), look: { type: "hero", hero } };
  });
  const enemies = floor.encounter.waves.flatMap((wave, w) =>
    wave.enemies.map((enemy, i): UnitInfo => {
      const monster = MONSTER_FOR_TEMPLATE[enemy.templateId];
      if (!monster) throw new Error(`no monster art for ${enemy.templateId}`);
      const template = data.enemies[enemy.templateId]!;
      return { uid: `E${w}-${i}`, side: "enemy", slot: enemy.slot, maxHp: scaleStats(template.stats, enemy.level, 1).hp, melee: isMelee(template), look: { type: "monster", monster } };
    }),
  );
  return { floor: floorNumber, result, units: [...allies, ...enemies] };
}
