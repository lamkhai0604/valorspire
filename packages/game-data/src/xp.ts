/**
 * Hero experience from the tower (ai-workspace valorspire/Plan/HERO-XP-v0.1.md
 * and AUTO-REPEAT-v0.1.md). The owner approved the win shares and the
 * one-level reserve on 2026-12-26. All other numbers are PROVISIONAL.
 */
import { levelCap } from "./progression.ts";

export type TowerResult = "firstClear" | "repeatClear" | "loss";

/** Share of a floor's experience for each result. A defeat earns nothing (owner decision, 2027-01-01; it was 15). */
export const TOWER_XP_PCT: Readonly<Record<TowerResult, number>> = { firstClear: 100, repeatClear: 40, loss: 0 };

/** TRIAL: a hero above the floor's reference level earns 10% less per extra level, never below 5%. */
export const OVERLEVEL_STEP_PCT = 10;
export const OVERLEVEL_MIN_PCT = 5;

/** What a first clear gives each hero of the squad. */
export const floorXp = (floor: number): number => 60 + 40 * floor;

/** How much of the usual experience a hero of this level still earns on a floor, in percent. */
export const xpEfficiencyPct = (level: number, referenceLevel: number): number =>
  Math.max(OVERLEVEL_MIN_PCT, 100 - OVERLEVEL_STEP_PCT * Math.max(0, level - referenceLevel));

/** Experience for one hero, from its level when the battle started. First clears ignore the level gap. Rounded once. */
export function towerXp(floorValue: number, result: TowerResult, level: number, referenceLevel: number): number {
  const efficiency = result === "firstClear" ? 100 : xpEfficiencyPct(level, referenceLevel);
  return Math.floor((floorValue * TOWER_XP_PCT[result] * efficiency + 5_000) / 10_000);
}

/** Experience needed to go from this level to the next. */
export const xpToNext = (level: number): number => 150 * level;

export interface HeroXp {
  level: number;
  /** Progress towards the next level. At the level cap this is the reserve, at most one level's worth. */
  xp: number;
}

/** True when a hero can take no more experience until it ascends. */
export const reserveFull = (hero: HeroXp, stars: number): boolean => hero.level >= levelCap(stars) && hero.xp >= xpToNext(hero.level);

/**
 * Adds experience and levels up as often as it allows. At the cap of the hero's
 * stars it banks up to one level's worth and drops the rest. After an ascension,
 * calling it with 0 spends the reserve exactly once.
 */
export function gainXp(hero: HeroXp, gained: number, stars: number): HeroXp & { credited: number } {
  if (!Number.isInteger(gained) || gained < 0) throw new RangeError(`experience must be a non-negative integer, got ${gained}`);
  const cap = levelCap(stars);
  let { level } = hero;
  let xp = hero.xp + gained;
  while (level < cap && xp >= xpToNext(level)) {
    xp -= xpToNext(level);
    level += 1;
  }
  const dropped = level >= cap ? Math.max(0, xp - xpToNext(level)) : 0;
  return { level, xp: xp - dropped, credited: gained - dropped };
}
