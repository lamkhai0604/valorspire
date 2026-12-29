import type { Point } from "../world/geometry.ts";
import { ENTRANCE_SECONDS } from "./stage.ts";

/**
 * Floors where a shadow opens a rift that releases the waves (owner decision
 * 2026-12-27, floor 5). Everything here is for the show; the log alone decides
 * the battle.
 */
export interface Rift {
  /** Middle of the tear, in arena pixels. */
  centre: Point;
  /** Where its creatures step out, on the ground below the tear. */
  mouth: Point;
  /** Feet of the shadow that opens it. */
  shadow: Point;
  /** Seconds before the fight: the shadow appears, opens the rift, and the party walks in. */
  intro: number;
  /** Seconds after a win, while the shadow speaks and fades. */
  farewell: number;
}

export const RIFTS: Readonly<Record<number, Rift>> = {
  5: { centre: { x: 1270, y: 390 }, mouth: { x: 1260, y: 560 }, shadow: { x: 1110, y: 610 }, intro: 4.4, farewell: 4.6 },
};

export const riftOf = (floor: number): Rift | null => RIFTS[floor] ?? null;

/** How long the party's walk before the fight takes on this floor. */
export const entranceSeconds = (floor: number): number => riftOf(floor)?.intro ?? ENTRANCE_SECONDS;
