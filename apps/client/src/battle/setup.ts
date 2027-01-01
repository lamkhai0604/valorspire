import { placeholderData, type AppearanceId, type FloorDef } from "@valorspire/game-data";
import { DEFAULT_FORMATION, runBattle, scaleStats, type BattleResult, type FormationId, type SquadMember, type UnitTemplate } from "@valorspire/sim";
import type { Point } from "../world/geometry.ts";
import type { HeroId } from "../world/heroes.ts";
import { MONSTER_FOR_TEMPLATE, type MonsterId } from "./monsters.ts";
import { ALLY_HOMES, enemyPlaces, GUEST_HOMES } from "./places.ts";
import { riftOf } from "./rift.ts";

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
  /** A hero's `wears` is fixed when the battle starts, so changing gear later never changes a battle or its replay. */
  look: { type: "hero"; hero: HeroId; wears: readonly AppearanceId[] } | { type: "monster"; monster: MonsterId };
  /** A hero who helps on this floor without being in the squad. */
  guest?: boolean;
  /** Where it steps onto the field from, when that is not the edge, such as a rift. */
  from?: Point;
}

/** A fallen monster holds its place until it has faded. */
const FADE_SECONDS = 0.45;

/** The engine's slot for a guest hero, behind the four of the squad. */
const HELPER_SLOT = 4;

export interface Battle {
  floor: number;
  result: BattleResult;
  units: UnitInfo[];
}

/** Hero IDs from the owner's registry. Others follow when their art is done. */
export const ART_FOR_TEMPLATE: Record<string, HeroId> = { H01: "kaelen", H02: "elyra", H03: "mira", H04: "corin", H05: "rhea", H06: "sylas", H07: "lyra", H08: "garrick", H09: "seraphine", H10: "aurel" };
/** Only heroes the battle data knows. Lyra's and Aurel's art is ready, but they wait until they join the roster. */
export const HERO_FOR_TEMPLATE: Record<string, HeroId> = Object.fromEntries(Object.entries(ART_FOR_TEMPLATE).filter(([id]) => id in placeholderData.heroes));

export const PLAYABLE_FLOORS: readonly number[] = [1, 2, 3, 4, 5, 6];

export const arenaFile = (floor: number): string => `floor-${floor}.webp`;

const isMelee = (template: UnitTemplate) => template.stats.range === 1;

/**
 * PROTOTYPE ONLY: runs the battle in the browser with placeholder data. In the
 * real game the server runs it and sends this result; everything after this
 * function only replays the log and never decides anything.
 */
export function fightFloor(floorNumber: number, seed: number, squad: readonly SquadMember[] = placeholderData.starterSquad, formation: FormationId = DEFAULT_FORMATION, guest = false, looks: Readonly<Record<string, readonly AppearanceId[]>> = {}): Battle {
  const data = placeholderData;
  const { encounter, helper } = shownFloor(floorNumber);
  // The guest only helps before the first clear (COMBAT-VALUES section 8).
  // A guest who is already in the squad does not join a second time.
  const joins = guest && helper !== undefined && !squad.some((m) => m.templateId === helper.member.templateId);
  const input = { seed, dataVersion: data.dataVersion, heroes: data.heroes, enemies: data.enemies, squad: [...squad], formation, encounter, ...(joins ? { helper } : {}) };
  return stageBattle(floorNumber, runBattle(input), squad, looks);
}

function shownFloor(floorNumber: number): FloorDef {
  const floor = placeholderData.floors.find((f) => f.floor === floorNumber);
  if (!floor || !PLAYABLE_FLOORS.includes(floorNumber)) throw new Error(`floor ${floorNumber} cannot be shown yet`);
  return floor;
}

/** Matches a finished battle with the pictures and health bars that show it. */
export function stageBattle(floorNumber: number, result: BattleResult, squad: readonly SquadMember[], looks: Readonly<Record<string, readonly AppearanceId[]>> = {}): Battle {
  const data = placeholderData;
  const floor = shownFloor(floorNumber);
  const homes = ALLY_HOMES[result.header.formation];
  const allies = squad.map((member): UnitInfo => {
    const uid = `A${member.slot}`;
    const hero = HERO_FOR_TEMPLATE[member.templateId];
    if (!hero) throw new Error(`no hero art for ${member.templateId}`);
    const template = data.heroes[member.templateId]!;
    return { uid, side: "ally", slot: member.slot, home: homes[member.slot]!, level: member.level, maxHp: scaleStats(template.stats, member.level, member.stars, template.rarity, member.bonus).hp, melee: isMelee(template), look: { type: "hero", hero, wears: Object.freeze([...(looks[member.templateId] ?? [])]) } };
  });
  const guests: UnitInfo[] = [];
  const helper = floor.helper;
  if (result.header.helperId && helper) {
    const hero = HERO_FOR_TEMPLATE[helper.member.templateId];
    if (!hero) throw new Error(`no hero art for ${helper.member.templateId}`);
    const template = data.heroes[helper.member.templateId]!;
    const { level, stars, bonus } = helper.member;
    guests.push({ uid: "H", side: "ally", slot: HELPER_SLOT, home: GUEST_HOMES[result.header.formation], level, maxHp: scaleStats(template.stats, level, stars, template.rarity, bonus).hp, melee: isMelee(template), look: { type: "hero", hero, wears: [] }, guest: true });
  }
  const rift = riftOf(floorNumber);
  const spawned = result.log.flatMap((e) => (e.type === "spawn" ? [e.t] : []));
  const died = new Map(result.log.flatMap((e) => (e.type === "death" ? [[e.unit, e.t] as const] : [])));
  const fading = FADE_SECONDS * result.header.ticksPerSecond;
  const places = enemyPlaces(
    floor.encounter.waves.flatMap((wave, w) =>
      wave.enemies.map((enemy) => {
        // A wave the fight never came to takes no one's place.
        const from = spawned[w] ?? Infinity;
        return { slot: enemy.slot, melee: isMelee(data.enemies[enemy.templateId]!), from, until: (died.get(`E${w}-${enemy.slot}`) ?? Infinity) + fading };
      }),
    ),
  );
  let next = 0;
  const enemies = floor.encounter.waves.flatMap((wave, w) =>
    wave.enemies.map((enemy): UnitInfo => {
      const monster = MONSTER_FOR_TEMPLATE[enemy.templateId];
      if (!monster) throw new Error(`no monster art for ${enemy.templateId}`);
      const template = data.enemies[enemy.templateId]!;
      const unit: UnitInfo = { uid: `E${w}-${enemy.slot}`, side: "enemy", slot: enemy.slot, home: places[next++]!, level: enemy.level, maxHp: scaleStats(template.stats, enemy.level, 1).hp, melee: isMelee(template), look: { type: "monster", monster } };
      return rift ? { ...unit, from: rift.mouth } : unit;
    }),
  );
  return { floor: floorNumber, result, units: [...allies, ...guests, ...enemies] };
}

/** Enough of a hero's gain to tell whether a level went up. */
export interface LevelChange {
  templateId: string;
  before: { level: number };
  after: { level: number };
}

/** Squad units whose hero gained a level in this fight. The guest is not the player's hero. */
export function levelledUnits(units: readonly UnitInfo[], gains: readonly LevelChange[]): string[] {
  const up = new Set(gains.filter((g) => g.after.level > g.before.level).map((g) => HERO_FOR_TEMPLATE[g.templateId]));
  return units.filter((u) => u.side === "ally" && !u.guest && u.look.type === "hero" && up.has(u.look.hero)).map((u) => u.uid);
}
