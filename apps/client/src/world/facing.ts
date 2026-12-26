/** Eight screen-relative facings, clockwise from north, in the order the sprite sheets use. */
export const FACINGS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"] as const;
export type Facing = (typeof FACINGS)[number];

/** One notch from `from` towards `to`, the short way round. A half turn goes clockwise. */
export function turnTowards(from: Facing, to: Facing): Facing {
  const i = FACINGS.indexOf(from);
  const clockwise = (FACINGS.indexOf(to) - i + 8) % 8;
  if (clockwise === 0) return from;
  return FACINGS[(i + (clockwise <= 4 ? 1 : 7)) % 8]!;
}

/** Facing for a movement on screen (y grows downward). Keeps `current` when there is no movement. */
export function facingFor(dx: number, dy: number, current: Facing): Facing {
  if (dx === 0 && dy === 0) return current;
  const clockwiseFromNorth = Math.atan2(dx, -dy);
  const index = Math.round(clockwiseFromNorth / (Math.PI / 4));
  return FACINGS[(index + 8) % 8]!;
}
