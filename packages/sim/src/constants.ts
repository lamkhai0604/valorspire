export const ENGINE_VERSION = "0.4.0";
export const TICKS_PER_SECOND = 10;

export const MAX_SQUAD_SIZE = 4;
export const HERO_SLOTS = 4;
/** The helper stands in the back row behind slots 2-3. */
export const HELPER_SLOT = 4;
export const ENEMY_SLOTS = 6;
export const MAX_LEVEL = 100;
export const MIN_STARS = 1;
export const MAX_STARS = 5;
/** One hour of battle time. */
export const MAX_TIME_LIMIT_TICKS = 36_000;
export const CRIT_MULTIPLIER_PCT = 150;

/**
 * PROVISIONAL scaling. Owned by the systems designer (ChatGPT) and the balance
 * analyst (Gemini); these values only exist so the engine can be tested.
 */
export const STAR_MULTIPLIER_PCT: readonly number[] = [100, 115, 130, 150, 175];
export const LEVEL_GROWTH_PCT = 8;
