/**
 * PROVISIONAL server-side game rules. Numbers are owned by the systems
 * designer (ChatGPT) and balance analyst (Gemini); they exist so the server
 * can be built and tested. Keep every tunable value in this file.
 */

export { INFIRMARY_BASE_SECONDS, INFIRMARY_MIN_FACTOR_PCT, INFIRMARY_MIN_SECONDS, infirmarySeconds } from "@valorspire/game-data";

/**
 * Owner decision D2 leaves the player with exactly four heroes until floor 5
 * is cleared and no reserves. Until the design says otherwise, a battle needs
 * a full, healthy squad; an injured hero means waiting for the infirmary.
 */
export const REQUIRED_SQUAD_SIZE = 4;

/** The floor whose first clear opens recruitment (D2). */
export const GACHA_UNLOCK_FLOOR = 5;

export const IDEMPOTENCY_KEY = /^[A-Za-z0-9_-]{8,64}$/;
