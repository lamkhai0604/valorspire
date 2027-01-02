import { Rng, cyrb53, type Rarity, type Role, type StatBonus } from "@valorspire/sim";
import type { HeroDef } from "./types.ts";

/**
 * Gear v0.1 (ai-workspace valorspire/Plan/EQUIPMENT-v0.1.md). Every name,
 * number and rule here is a TRIAL proposal until it has been reviewed.
 */
export const GEAR_SLOTS = ["weapon", "armor", "charm"] as const;
export type GearSlot = (typeof GEAR_SLOTS)[number];
export const MAX_PLUS = 5;
/** Each enhancement adds this share of the piece's own stats. */
const PLUS_PCT = 20;
const RARITY_POWER_PCT: Readonly<Record<Rarity, number>> = { common: 100, rare: 150, epic: 220 };
const ENHANCE_GOLD: Readonly<Record<Rarity, number>> = { common: 20, rare: 35, epic: 60 };
const SALVAGE_GOLD: Readonly<Record<Rarity, number>> = { common: 15, rare: 40, epic: 100 };

export interface GearLine {
  slot: GearSlot;
  /** Classes that can use it. */
  roles: readonly Role[];
  /** Stats of a Common piece. */
  stats: StatBonus;
  names: Readonly<Record<Rarity, string>>;
}

const everyone: readonly Role[] = ["tank", "warrior", "archer", "healer", "mage", "assassin", "support"];
const line = (slot: GearSlot, roles: readonly Role[], stats: StatBonus, common: string, rare: string, epic: string): GearLine => ({ slot, roles, stats, names: { common, rare, epic } });

export const GEAR_LINES = {
  shield: line("weapon", ["tank"], { atk: 5, def: 5 }, "Militia Shield", "Oathkeeper Shield", "Bulwark of Names"),
  greatsword: line("weapon", ["warrior"], { atk: 7 }, "Iron Greatsword", "Duelist's Greatsword", "Midnight Greatsword"),
  bow: line("weapon", ["archer"], { atk: 6 }, "Hunter's Bow", "Wayfinder Bow", "Starfall Bow"),
  daggers: line("weapon", ["assassin"], { atk: 6 }, "Paired Daggers", "Twilight Daggers", "New Moon Daggers"),
  staff: line("weapon", ["healer"], { matk: 6 }, "Ash Staff", "Lantern Staff", "Staff of First Light"),
  tome: line("weapon", ["mage"], { matk: 7 }, "Worn Spellbook", "Inkbound Grimoire", "Book of Unwritten Names"),
  /** Lyra's weapon line (P1 brief, trial stats). Not in DROP_LINES yet: drop tables come with the loot work. */
  harp: line("weapon", ["support"], { matk: 6 }, "Traveler's Lyre", "Moonstring Harp", "Harp of the Seventh Star"),
  plate: line("armor", ["tank", "warrior"], { hp: 40, def: 5 }, "Iron Cuirass", "Gatekeeper Plate", "Spireguard Plate"),
  coat: line("armor", ["archer", "assassin"], { hp: 30, def: 3 }, "Leather Jerkin", "Ranger's Coat", "Starweave Coat"),
  robe: line("armor", ["healer", "mage", "support"], { hp: 25, mdef: 5 }, "Linen Robe", "Scholar's Robe", "Robe of Quiet Stars"),
  vigor: line("charm", everyone, { hp: 35 }, "Glass Heart", "Heartstone", "Ember Heart"),
  might: line("charm", ["tank", "warrior", "archer", "assassin"], { atk: 5 }, "Wolf Fang", "Warlord's Fang", "Fang of the Old King"),
  focus: line("charm", ["healer", "mage", "support"], { matk: 5 }, "Glass Nib", "Silver Nib", "Astral Nib"),
  ward: line("charm", everyone, { def: 3, mdef: 5 }, "Copper Bell", "Warding Bell", "Bell of the Last Hour"),
  // Alternative lines (P1 brief §3, trial stats): a different choice at the same rarity, not an upgrade.
  // Only the forge makes them, as Common pieces. They are not in DROP_LINES. Hearth has 5 magic, not the
  // brief's 4, so that every enhancement adds something (4 and 4 round to no gain at +1).
  bastion: line("weapon", ["tank"], { atk: 2, def: 8 }, "Bastion Guard", "Bastion Wall", "Bastion of the Bridge"),
  sentinel: line("weapon", ["warrior"], { atk: 5, def: 3 }, "Sentinel Blade", "Sentinel's Oath", "Sentinel of Dawn"),
  longwatch: line("weapon", ["archer"], { atk: 4, hp: 15 }, "Longwatch Bow", "Longwatch Recurve", "Longwatch Starbow"),
  duskwatch: line("weapon", ["assassin"], { atk: 4, hp: 15 }, "Duskwatch Daggers", "Duskwatch Fangs", "Duskwatch Eclipse"),
  hearth: line("weapon", ["healer"], { matk: 5, mdef: 4 }, "Hearth Staff", "Hearth Lantern", "Hearth of First Light"),
  wardbound: line("weapon", ["mage"], { matk: 5, mdef: 3 }, "Wardbound Tome", "Wardbound Codex", "Wardbound Testament"),
} as const satisfies Record<string, GearLine>;
export type GearLineId = keyof typeof GEAR_LINES;
/**
 * Drop pool 1: the lines a repeat win can drop, in a fixed order. Never edit it. A new pool is a new
 * constant, and a batch keeps the ordered pool it started with, so a batch already running never changes.
 */
const DROP_POOL_1: readonly GearLineId[] = ["shield", "greatsword", "bow", "daggers", "staff", "tome", "plate", "coat", "robe", "vigor", "might", "focus", "ward"];
/** The pool a batch started today takes. */
const DROP_LINES = DROP_POOL_1;
/** How gearDrop turns a seed into a piece. A new way gets a new number, and a batch keeps the number it started with. */
export const GEAR_DROP_ALGORITHM = 1;

export interface GearDrop {
  line: GearLineId;
  rarity: Rarity;
}

export interface GearItem extends GearDrop {
  /** Enhancements, 0 to MAX_PLUS. */
  plus: number;
}

export const gearLine = (item: GearDrop): GearLine => GEAR_LINES[item.line];
export const gearName = (item: GearDrop): string => gearLine(item).names[item.rarity];
export const canWear = (role: Role, item: GearDrop): boolean => gearLine(item).roles.includes(role);

export function gearStats({ line: id, rarity, plus }: GearItem): StatBonus {
  const power = RARITY_POWER_PCT[rarity] * (100 + PLUS_PCT * plus);
  return Object.fromEntries(Object.entries(GEAR_LINES[id].stats).map(([stat, value]) => [stat, Math.floor((value * power) / 10_000)]));
}

/** Everything worn, added up. */
export function gearBonus(items: readonly GearItem[]): StatBonus {
  const sum: StatBonus = {};
  for (const item of items) for (const [stat, value] of Object.entries(gearStats(item)) as Array<[keyof StatBonus, number]>) sum[stat] = (sum[stat] ?? 0) + value;
  return sum;
}

/** Gold for the next enhancement. */
export const enhanceCost = ({ rarity, plus }: GearItem): number => ENHANCE_GOLD[rarity] * (plus + 1);

/** A fixed price, and half of the gold spent on enhancing it. */
export const salvageGold = ({ rarity, plus }: GearItem): number => SALVAGE_GOLD[rarity] + Math.floor((ENHANCE_GOLD[rarity] * plus * (plus + 1)) / 4);

/** How much a piece helps this hero, only for sorting and for Equip best. */
export function gearScore(hero: Pick<HeroDef, "damageType">, item: GearItem): number {
  const { hp = 0, atk = 0, def = 0, matk = 0, mdef = 0 } = gearStats(item);
  const [main, other] = hero.damageType === "physical" ? [atk, matk] : [matk, atk];
  return hp * 0.12 + main + other * 0.1 + def * 0.8 + mdef * 0.4;
}

/** The best piece for each slot this hero can fill. On a tie the earlier piece stays, so nothing swaps for no reason. */
export function bestGear<T extends GearItem>(hero: Pick<HeroDef, "damageType" | "role">, items: readonly T[]): T[] {
  return GEAR_SLOTS.flatMap((slot) => {
    const fits = items.filter((i) => gearLine(i).slot === slot && canWear(hero.role, i));
    return fits.length > 0 ? [fits.reduce((best, i) => (gearScore(hero, i) > gearScore(hero, best) ? i : best))] : [];
  });
}

/** Given once with the first clear of a floor. */
export const FIRST_CLEAR_GEAR: Readonly<Record<number, readonly GearDrop[]>> = {
  1: [{ line: "shield", rarity: "common" }, { line: "bow", rarity: "common" }],
  2: [{ line: "staff", rarity: "common" }, { line: "tome", rarity: "common" }],
  3: [{ line: "plate", rarity: "common" }, { line: "vigor", rarity: "rare" }],
  4: [{ line: "robe", rarity: "rare" }, { line: "might", rarity: "rare" }],
  5: [{ line: "greatsword", rarity: "rare" }, { line: "ward", rarity: "epic" }],
  6: [{ line: "coat", rarity: "common" }, { line: "harp", rarity: "common" }],
};

/** Chance that a repeated win drops one piece, and how rare it is, in per cent. */
export const DROP_CHANCE = 35;
const DROP_RARITY: Readonly<Record<number, { rare: number; epic: number }>> = {
  1: { rare: 8, epic: 0 },
  2: { rare: 14, epic: 0 },
  3: { rare: 20, epic: 2 },
  4: { rare: 26, epic: 3 },
  5: { rare: 32, epic: 5 },
  // Floors 6-10, P1 brief §4: Common/Rare/Epic 60/34/6 down to 50/40/10. TRIAL, data only until the floors are built.
  6: { rare: 34, epic: 6 },
  7: { rare: 35, epic: 7 },
  8: { rare: 37, epic: 8 },
  9: { rare: 39, epic: 9 },
  10: { rare: 40, epic: 10 },
};

/** The gear odds, drop way and ordered pool of one floor, kept with a batch so a rule change later never changes its drops. */
export interface GearDropRules {
  chance: number;
  rare: number;
  epic: number;
  /** The drop way. Batches kept before it was stored use way 1. */
  algorithm?: number;
  /** The ordered pool. Batches kept before it was stored use pool 1. */
  pool?: readonly GearLineId[];
}
/** A floor without a row is a data mistake once it can be played, so it throws instead of dropping Common by default. */
export function gearDropRules(floor: number): GearDropRules {
  const odds = DROP_RARITY[floor];
  if (!odds) throw new Error(`floor ${floor} has no gear drop row`);
  return { chance: DROP_CHANCE, ...odds, algorithm: GEAR_DROP_ALGORITHM, pool: [...DROP_LINES] };
}

/** What a won battle of a batch drops. It depends only on the batch, the battle's number and the odds kept with the batch, so settling twice cannot change it. */
export function gearDrop(floor: number, batchSeed: number, battle: number, odds: GearDropRules = gearDropRules(floor)): GearDrop | null {
  const { rare, epic, algorithm = 1, pool = DROP_POOL_1 } = odds;
  // Only way 1 exists. A batch kept under a way this build does not know must not be paid by a guess.
  if (algorithm !== 1) throw new Error(`gear drop way ${algorithm} is not known`);
  if (pool.length === 0) throw new Error("gear drop pool is empty");
  const rng = new Rng(parseInt(cyrb53(`gear:${batchSeed}:${battle}`).slice(-8), 16));
  if (rng.int(100) >= odds.chance) return null;
  const roll = rng.int(100);
  return { line: pool[rng.int(pool.length)]!, rarity: roll < epic ? "epic" : roll < epic + rare ? "rare" : "common" };
}
