import { HERO_SLOTS } from "./constants.ts";

/**
 * Rank of each hero slot, 0 = nearest the enemy. The name reads from the front
 * back. This is the only place that knows it: the simulator, server and screens
 * all ask here.
 */
export const FORMATIONS = {
  "3-1": [0, 0, 0, 1],
  "1-2-1": [0, 1, 1, 2],
  "1-3": [0, 1, 1, 1],
  "2-2": [0, 0, 1, 1],
} as const satisfies Record<string, readonly number[]>;

export type FormationId = keyof typeof FORMATIONS;
export const FORMATION_IDS = Object.keys(FORMATIONS) as [FormationId, ...FormationId[]];
/** Every battle before formations existed was fought in this one. */
export const DEFAULT_FORMATION: FormationId = "2-2";

export const isFormation = (id: unknown): id is FormationId => typeof id === "string" && Object.hasOwn(FORMATIONS, id);

/** Slots of each rank, front rank first. */
export function formationRanks(id: FormationId): number[][] {
  const ranks: number[][] = [];
  FORMATIONS[id].forEach((rank, slot) => (ranks[rank] ??= []).push(slot));
  return ranks;
}

/** The helper stands in the rearmost rank. */
export const heroRank = (id: FormationId, slot: number): number => FORMATIONS[id][Math.min(slot, HERO_SLOTS - 1)]!;
/**
 * Enemy slots 0-2 are the front rank and 3-5 the rear, as before. Large survival
 * waves add 6-7 to the front and 8-9 to the rear.
 */
const ENEMY_RANKS = [0, 0, 0, 1, 1, 1, 0, 0, 1, 1] as const;
export const enemyRank = (slot: number): number => ENEMY_RANKS[slot] ?? 1;
