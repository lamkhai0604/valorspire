/**
 * PROVISIONAL server-side game rules. Numbers are owned by the systems
 * designer (ChatGPT) and balance analyst (Gemini); they exist so the server
 * can be built and tested. Keep every tunable value in this file.
 */

/** Base infirmary time in seconds (T0 in GDD v0.3). */
export const INFIRMARY_BASE_SECONDS = 120;
/** Never let recovery reach zero or below (S0.2 Q5 noted the GDD formula goes negative at infirmary level 14). */
export const INFIRMARY_MIN_FACTOR_PCT = 20;
export const INFIRMARY_MIN_SECONDS = 30;

/**
 * GDD v0.3: T = T0 × (1 + 0.1 × heroLevel) × (1 − 0.08 × (infirmaryLevel − 1)),
 * with the infirmary factor floored at 20% and the result rounded up to whole seconds.
 * Integer arithmetic only.
 */
export function infirmarySeconds(heroLevel: number, infirmaryLevel: number): number {
  const heroPct = 100 + 10 * heroLevel;
  const infPct = Math.max(INFIRMARY_MIN_FACTOR_PCT, 100 - 8 * (infirmaryLevel - 1));
  const seconds = Math.ceil((INFIRMARY_BASE_SECONDS * heroPct * infPct) / 10_000);
  return Math.max(INFIRMARY_MIN_SECONDS, seconds);
}

/**
 * Owner decision D2 leaves the player with exactly four heroes until floor 5
 * is cleared and no reserves. Until the design says otherwise, a battle needs
 * a full, healthy squad; an injured hero means waiting for the infirmary.
 */
export const REQUIRED_SQUAD_SIZE = 4;

/** The floor whose first clear opens recruitment (D2). */
export const GACHA_UNLOCK_FLOOR = 5;

export const IDEMPOTENCY_KEY = /^[A-Za-z0-9_-]{8,64}$/;
