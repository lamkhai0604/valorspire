import type { FormationId } from "@valorspire/sim";
import type { Point } from "../world/geometry.ts";

/** Arena places by slot. A rank of three stands in a zigzag, so no health bar covers a face. */
export const ALLY_HOMES: Record<FormationId, readonly Point[]> = {
  "3-1": [{ x: 540, y: 400 }, { x: 445, y: 545 }, { x: 520, y: 690 }, { x: 285, y: 555 }],
  "1-2-1": [{ x: 530, y: 550 }, { x: 410, y: 425 }, { x: 385, y: 685 }, { x: 260, y: 555 }],
  "1-3": [{ x: 530, y: 550 }, { x: 340, y: 400 }, { x: 240, y: 545 }, { x: 310, y: 690 }],
  "2-2": [{ x: 520, y: 450 }, { x: 490, y: 650 }, { x: 325, y: 400 }, { x: 290, y: 690 }],
};
/**
 * By slot: 0-2 and 7 in front, 3-6 behind them, 8-9 at the rear. All of them are on the floor of every arena, and far
 * enough apart that the Chieftain in slot 0 hides nobody.
 */
export const ENEMY_HOMES: readonly Point[] = [
  { x: 1150, y: 460 }, { x: 1180, y: 650 }, { x: 1130, y: 555 }, { x: 1405, y: 475 }, { x: 1370, y: 670 }, { x: 1360, y: 565 },
  { x: 1405, y: 385 }, { x: 1235, y: 740 }, { x: 1425, y: 400 }, { x: 1455, y: 610 },
  // Spare places at the front, for a new wave that finds the last one still fighting.
  { x: 1110, y: 725 }, { x: 1380, y: 755 },
];
/** Close fighters and those who shoot end up in two separate columns (stage.ts), so each has its own places. */
const FRONT: readonly number[] = [0, 1, 2, 3, 4, 5, 6, 7, 10, 11];
const REAR: readonly number[] = [3, 4, 5, 8, 9];

/** An enemy waiting for a place, with the battle times between which it needs one. */
export interface Arrival {
  slot: number;
  melee: boolean;
  from: number;
  until: number;
}

/**
 * Gives every enemy a place nobody else holds while it is there. Each wave counts its slots from 0, so without this a
 * new wave would stand inside what is left of the last one. An enemy keeps its slot's place when that is free;
 * otherwise it takes the nearest free one. `arrivals` are in order of time.
 */
export function enemyPlaces(arrivals: readonly Arrival[]): Point[] {
  const held: number[] = [];
  const free = (place: number, i: number) => arrivals.every((other, j) => j === i || held[j] !== place || other.melee !== arrivals[i]!.melee || other.until <= arrivals[i]!.from || other.from >= arrivals[i]!.until);
  // First those who can keep their own place, so that nobody is pushed out by one who cannot.
  arrivals.forEach((a, i) => {
    if (free(a.slot, i)) held[i] = a.slot;
  });
  arrivals.forEach((a, i) => {
    if (held[i] !== undefined) return;
    const own = ENEMY_HOMES[a.slot]!;
    const open = (a.melee ? FRONT : REAR).filter((place) => free(place, i));
    // With all of them taken the field is full, and it has to share.
    held[i] = open.sort((p, q) => distance(ENEMY_HOMES[p]!, own) - distance(ENEMY_HOMES[q]!, own))[0] ?? a.slot;
  });
  return held.map((place) => ENEMY_HOMES[place]!);
}

const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * Where enemies stand around one target when they strike it, from the first to come to the last: a front row of three,
 * then rows behind it. `back` is added to the monster's own reach.
 */
export const STRIKE_LANES: ReadonlyArray<{ back: number; down: number }> = [
  { back: 0, down: 14 }, { back: 12, down: -40 }, { back: 12, down: 68 },
  { back: 88, down: 30 }, { back: 92, down: -24 }, { back: 92, down: 84 },
  { back: 170, down: 14 }, { back: 176, down: -40 }, { back: 176, down: 68 },
];
/** Where a guest hero stands, out of the way of the four in each formation. */
export const GUEST_HOMES: Record<FormationId, Point> = {
  "3-1": { x: 300, y: 415 },
  "1-2-1": { x: 255, y: 420 },
  "1-3": { x: 445, y: 690 },
  "2-2": { x: 300, y: 545 },
};
