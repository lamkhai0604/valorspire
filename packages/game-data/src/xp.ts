/**
 * Hero experience from the tower (ai-workspace valorspire/Plan/HERO-XP-v0.1.md,
 * owner decision 2026-12-26). The rules are approved; the numbers are PROVISIONAL.
 */
import { levelCap } from "./progression.ts";

export type TowerResult = "firstClear" | "repeatClear" | "loss";

/** Share of a floor's experience for each result. */
export const TOWER_XP_PCT: Readonly<Record<TowerResult, number>> = { firstClear: 100, repeatClear: 30, loss: 25 };

/** What a first clear gives each hero of the squad. */
export const floorXp = (floor: number): number => 60 + 40 * floor;

export const towerXp = (floorValue: number, result: TowerResult): number => Math.floor((floorValue * TOWER_XP_PCT[result]) / 100);

/** Experience needed to go from this level to the next. */
export const xpToNext = (level: number): number => 150 * level;

export interface HeroXp {
  level: number;
  /** Progress towards the next level. Always 0 at the level cap. */
  xp: number;
}

/** Adds experience and levels up as often as it allows. Experience past the star's level cap is not kept. */
export function gainXp(hero: HeroXp, gained: number, stars: number): HeroXp {
  if (!Number.isInteger(gained) || gained < 0) throw new RangeError(`experience must be a non-negative integer, got ${gained}`);
  const cap = levelCap(stars);
  let { level } = hero;
  let xp = hero.xp + gained;
  while (level < cap && xp >= xpToNext(level)) {
    xp -= xpToNext(level);
    level += 1;
  }
  return { level, xp: level >= cap ? 0 : xp };
}
