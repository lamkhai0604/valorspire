import { placeholderData, type FloorDef } from "@valorspire/game-data";
import { DEFAULT_FORMATION, runBattle, scaleStats, type BattleResult, type FormationId, type SquadMember, type UnitTemplate } from "@valorspire/sim";
import type { Point } from "../world/geometry.ts";
import type { HeroId } from "../world/heroes.ts";
import { ALLY_HOMES, ENEMY_HOMES } from "./places.ts";

export type MonsterId = "slime";

export interface UnitInfo {
  uid: string;
  side: "ally" | "enemy";
  slot: number;
  /** Where it stands before the lines meet. */
  home: Point;
  maxHp: number;
  /** Fights at close range, so it runs up to the front line. */
  melee: boolean;
  level: number;
  look: { type: "hero"; hero: HeroId } | { type: "monster"; monster: MonsterId };
}

export interface Battle {
  floor: number;
  result: BattleResult;
  units: UnitInfo[];
}

/** Hero IDs from the owner's registry: Kaelen tank, Elyra archer, Mira healer, Corin mage. */
export const HERO_FOR_TEMPLATE: Record<string, HeroId> = { H01: "kaelen", H02: "elyra", H03: "mira", H04: "corin" };
/** Floor 1 is two Starshard Slimes. Other floors need their own monsters before they can be shown. */
const MONSTER_FOR_TEMPLATE: Record<string, MonsterId> = { E01: "slime" };

export const PLAYABLE_FLOORS: readonly number[] = [1];

const isMelee = (template: UnitTemplate) => template.stats.range === 1;

/**
 * PROTOTYPE ONLY: runs the battle in the browser with placeholder data. In the
 * real game the server runs it and sends this result; everything after this
 * function only replays the log and never decides anything.
 */
export function fightFloor(floorNumber: number, seed: number, squad: readonly SquadMember[] = placeholderData.starterSquad, formation: FormationId = DEFAULT_FORMATION): Battle {
  const data = placeholderData;
  const { encounter } = shownFloor(floorNumber);
  return stageBattle(floorNumber, runBattle({ seed, dataVersion: data.dataVersion, heroes: data.heroes, enemies: data.enemies, squad: [...squad], formation, encounter }), squad);
}

function shownFloor(floorNumber: number): FloorDef {
  const floor = placeholderData.floors.find((f) => f.floor === floorNumber);
  if (!floor || !PLAYABLE_FLOORS.includes(floorNumber)) throw new Error(`floor ${floorNumber} cannot be shown yet`);
  return floor;
}

/** Matches a finished battle with the pictures and health bars that show it. */
export function stageBattle(floorNumber: number, result: BattleResult, squad: readonly SquadMember[]): Battle {
  const data = placeholderData;
  const floor = shownFloor(floorNumber);
  const homes = ALLY_HOMES[result.header.formation];
  const allies = squad.map((member): UnitInfo => {
    const uid = `A${member.slot}`;
    const hero = HERO_FOR_TEMPLATE[member.templateId];
    if (!hero) throw new Error(`no hero art for ${member.templateId}`);
    const template = data.heroes[member.templateId]!;
    return { uid, side: "ally", slot: member.slot, home: homes[member.slot]!, level: member.level, maxHp: scaleStats(template.stats, member.level, member.stars, template.rarity).hp, melee: isMelee(template), look: { type: "hero", hero } };
  });
  const enemies = floor.encounter.waves.flatMap((wave, w) =>
    wave.enemies.map((enemy, i): UnitInfo => {
      const monster = MONSTER_FOR_TEMPLATE[enemy.templateId];
      if (!monster) throw new Error(`no monster art for ${enemy.templateId}`);
      const template = data.enemies[enemy.templateId]!;
      return { uid: `E${w}-${i}`, side: "enemy", slot: enemy.slot, home: ENEMY_HOMES[enemy.slot]!, level: enemy.level, maxHp: scaleStats(template.stats, enemy.level, 1).hp, melee: isMelee(template), look: { type: "monster", monster } };
    }),
  );
  return { floor: floorNumber, result, units: [...allies, ...enemies] };
}
