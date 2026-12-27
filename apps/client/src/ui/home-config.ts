/**
 * Which counters the home screen shows. PENDING owner decision (UI-01 A review):
 * these are the recommended defaults, kept in one place so they are easy to change.
 */
export const HOME_COUNTERS = {
  /** The highest tower floor cleared, instead of a player level that has no design. */
  highestFloor: true,
  gold: true,
} as const;

/**
 * PROTOTYPE ONLY: the summoning circle opens after floor 5 (owner decision D2),
 * and the server keeps that rule. Floors 4 and 5 cannot be played here yet, so
 * the prototype opens it after floor 3.
 */
export const SUMMON_OPENS = 3;
