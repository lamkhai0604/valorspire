export const ENGINE_VERSION = "0.6.0";
export const TICKS_PER_SECOND = 10;

export const MAX_SQUAD_SIZE = 4;
export const HERO_SLOTS = 4;
/** The helper stands in the back row behind slots 2-3. */
export const HELPER_SLOT = 4;
export const ENEMY_SLOTS = 6;
export const MAX_LEVEL = 100;
export const MIN_STARS = 1;
export const MAX_STARS = 6;
/** One hour of battle time. */
export const MAX_TIME_LIMIT_TICKS = 36_000;
export const CRIT_MULTIPLIER_PCT = 150;
/** Every hit deals between 90% and 110% of its calculated damage (owner decision, 2026-12-26). */
export const DAMAGE_SPREAD_PCT = 10;

/** Hero progression v0.2 §2: rarity and stars, in percentage points of the base stat. They add, never multiply. */
export const RARITY_PCT = { common: 100, rare: 115, epic: 130 } as const;
export const STAR_BONUS_PCT: readonly number[] = [0, 10, 20, 30, 40, 50];
/** PROVISIONAL: flat gain per level, in percent of the base stat. The design has not set level gains yet. */
export const LEVEL_GROWTH_PCT = 8;
